import "server-only";
import type Stripe from "stripe";
import { refundOrder, type Fulfillment, type Order } from "@/lib/payments";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyCloset } from "@/lib/notify";
import type { ClosetOrder } from "@/lib/closet";

/**
 * Festive Closet steps that run from Stripe's webhooks: confirm a paid rental
 * or purchase, free the dates when a checkout expires, and track the deposit hold.
 */
export const closetHooks: Fulfillment = {
  async closetPaid(order: Order, session: Stripe.Checkout.Session) {
    const db = createAdminClient();
    const { data: co } = await db.from("closet_orders").select("*").eq("id", order.closet_order_id!).maybeSingle();
    if (!co) return;
    if (co.status !== "requested") {
      // The checkout expired and the dates were let go before the payment landed.
      await refundOrder(order, { reason: "Your checkout expired before the payment went through.", requestedBy: null });
      return;
    }
    // Rentals and a sale of the same outfit can race during checkout; whichever loses is refunded.
    const { data: listing } = await db.from("closet_listings").select("sold").eq("id", co.listing_id).single();
    const { count: activeRentals } = await db
      .from("closet_orders")
      .select("id", { count: "exact", head: true })
      .eq("listing_id", co.listing_id)
      .eq("kind", "rental")
      .in("status", ["paid", "handed_off"]);
    if ((co.kind === "rental" && listing?.sold) || (co.kind === "purchase" && (listing?.sold || activeRentals))) {
      await db.from("closet_orders").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", co.id);
      await refundOrder(order, { reason: "Someone else got this outfit first.", requestedBy: null });
      return;
    }
    // Remember the card Stripe saved, so the deposit can be held at handoff.
    let paymentMethod: string | null = null;
    if (co.kind === "rental" && co.deposit_cents > 0 && order.stripe_payment_intent_id) {
      const pi = await getStripe().paymentIntents.retrieve(order.stripe_payment_intent_id);
      paymentMethod = typeof pi.payment_method === "string" ? pi.payment_method : (pi.payment_method?.id ?? null);
    }
    await db
      .from("closet_orders")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
        stripe_customer_id: typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null),
        payment_method_id: paymentMethod,
      })
      .eq("id", co.id);
    if (co.kind === "purchase") await db.from("closet_listings").update({ sold: true }).eq("id", co.listing_id);
  },

  async closetExpired(order: Order) {
    await createAdminClient().from("closet_orders").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", order.closet_order_id!).eq("status", "requested");
  },

  async closetRefunded(order: Order) {
    const db = createAdminClient();
    const { data: co } = await db.from("closet_orders").select("*").eq("id", order.closet_order_id!).maybeSingle();
    if (!co) return;
    await db.from("closet_orders").update({ status: "refunded", cancelled_at: new Date().toISOString() }).eq("id", co.id);
    if (co.kind === "purchase") await db.from("closet_listings").update({ sold: false }).eq("id", co.listing_id);
    if (co.deposit_status === "held" && co.deposit_payment_intent_id) await releaseDeposit(co);
  },

  /** Deposit holds report their status here. */
  async paymentIntent(event: Stripe.Event) {
    const pi = event.data.object as Stripe.PaymentIntent;
    if (pi.metadata?.kind !== "deposit" || !pi.metadata.closet_order_id) return;
    const db = createAdminClient();
    const now = new Date().toISOString();
    const id = pi.metadata.closet_order_id;
    if (event.type === "payment_intent.amount_capturable_updated") {
      await db.from("closet_orders").update({ deposit_status: "held" }).eq("id", id).in("deposit_status", ["none", "failed"]);
    } else if (event.type === "payment_intent.canceled") {
      const expired = pi.cancellation_reason === "automatic";
      const { data: co } = await db.from("closet_orders").select("status").eq("id", id).single();
      await db
        .from("closet_orders")
        .update({
          deposit_status: expired ? "expired" : "released",
          ...(co?.status === "returned" ? { status: "deposit_released" as const, deposit_released_at: now } : {}),
        })
        .eq("id", id);
      if (co?.status === "returned") await notifyCloset(id, "deposit_released");
    } else if (event.type === "payment_intent.succeeded") {
      await db.from("closet_orders").update({ deposit_status: "captured", status: "deposit_released", deposit_released_at: now }).eq("id", id);
    } else if (event.type === "payment_intent.payment_failed") {
      await db.from("closet_orders").update({ deposit_status: "failed" }).eq("id", id);
    }
  },
};

/**
 * Places the deposit as a hold (authorization) on the card the renter paid
 * with. It isn't charged unless an admin keeps some of it for damage.
 */
export async function holdDeposit(co: ClosetOrder, sellerAccount: string) {
  if (!co.stripe_customer_id || !co.payment_method_id) throw new Error("No saved card for the deposit.");
  const pi = await getStripe().paymentIntents.create(
    {
      amount: co.deposit_cents,
      currency: "usd",
      customer: co.stripe_customer_id,
      payment_method: co.payment_method_id,
      off_session: true,
      confirm: true,
      capture_method: "manual",
      description: `Refundable deposit: ${co.listing_title}`,
      transfer_data: { destination: sellerAccount },
      on_behalf_of: sellerAccount,
      metadata: { kind: "deposit", closet_order_id: co.id },
    },
    { idempotencyKey: `deposit-${co.id}` },
  );
  await createAdminClient()
    .from("closet_orders")
    .update({ deposit_payment_intent_id: pi.id, deposit_status: pi.status === "requires_capture" ? "held" : "failed" })
    .eq("id", co.id);
  return pi;
}

/** Releases the hold; the renter is never charged. */
export async function releaseDeposit(co: ClosetOrder) {
  if (!co.deposit_payment_intent_id) return;
  await getStripe().paymentIntents.cancel(co.deposit_payment_intent_id, { cancellation_reason: "requested_by_customer" });
}

/** Keeps part or all of the deposit for damage (admins only). The rest of the hold is released automatically. */
export async function captureDeposit(co: ClosetOrder, amountCents: number) {
  if (!co.deposit_payment_intent_id) throw new Error("There's no deposit hold on this order.");
  await getStripe().paymentIntents.capture(co.deposit_payment_intent_id, { amount_to_capture: amountCents });
}
