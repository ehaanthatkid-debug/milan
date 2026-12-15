import "server-only";
import { randomBytes } from "node:crypto";
import type Stripe from "stripe";
import { serviceFeeCents } from "@/lib/fees";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database, Tables } from "@/lib/supabase/database.types";

export type Order = Tables<"orders">;
type Kind = Database["public"]["Enums"]["order_kind"];

/** Customers can cancel paid tickets and bookings for a full refund up to this many days before the date. */
export const CANCEL_WINDOW_DAYS = 7;

/** Unpaid checkouts hold tickets or dates for this long (Stripe's minimum is 30 minutes). */
const CHECKOUT_MINUTES = 31;

export function siteUrl(request: Request) {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

export function ticketCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(10);
  return `MLN-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("").replace(/(.{5})/, "$1-")}`;
}

// ---------------------------------------------------------------------------
// Connected accounts
// ---------------------------------------------------------------------------

export async function payoutAccount(profileId: string) {
  const { data } = await createAdminClient().from("payout_accounts").select("*").eq("profile_id", profileId).maybeSingle();
  return data;
}

/** Creates the person's Stripe Express account the first time, then returns a link to Stripe's onboarding. */
export async function onboardingLink(profile: { id: string; email: string | null }, site: string) {
  const stripe = getStripe();
  const db = createAdminClient();
  let account = await payoutAccount(profile.id);
  if (!account) {
    const created = await stripe.accounts.create({
      type: "express",
      country: "US",
      email: profile.email ?? undefined,
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      business_profile: { product_description: "Event tickets, vendor services, or festive wear sold through Milan" },
      metadata: { profile_id: profile.id },
    });
    const { data, error } = await db
      .from("payout_accounts")
      .insert({ profile_id: profile.id, stripe_account_id: created.id })
      .select("*")
      .single();
    if (error) throw error;
    account = data;
  }
  const link = await stripe.accountLinks.create({
    account: account.stripe_account_id,
    type: "account_onboarding",
    refresh_url: `${site}/payouts?refresh=1`,
    return_url: `${site}/payouts?return=1`,
  });
  return link.url;
}

/** Pulls the account's current status from Stripe (the account.updated webhook does this too). */
export async function syncPayoutAccount(stripeAccountId: string) {
  const acct = await getStripe().accounts.retrieve(stripeAccountId);
  await updatePayoutFlags(acct);
  return acct;
}

async function updatePayoutFlags(acct: Stripe.Account) {
  await createAdminClient()
    .from("payout_accounts")
    .update({
      charges_enabled: !!acct.charges_enabled,
      payouts_enabled: !!acct.payouts_enabled,
      details_submitted: !!acct.details_submitted,
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_account_id", acct.id);
}

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------

export async function stripeCustomerFor(profile: { id: string; email: string | null; display_name: string }) {
  const db = createAdminClient();
  const { data } = await db.from("stripe_customers").select("stripe_customer_id").eq("profile_id", profile.id).maybeSingle();
  if (data) return data.stripe_customer_id;
  const customer = await getStripe().customers.create({ email: profile.email ?? undefined, name: profile.display_name || undefined, metadata: { profile_id: profile.id } });
  await db.from("stripe_customers").insert({ profile_id: profile.id, stripe_customer_id: customer.id });
  return customer.id;
}

type CheckoutInput = {
  kind: Kind;
  buyer: { id: string; email: string | null; display_name: string };
  sellerId: string;
  sellerAccount: string;
  items: { name: string; unitCents: number; quantity: number }[];
  description: string;
  links: { event_id?: string; booking_id?: string; closet_order_id?: string };
  ticketLines?: { ticket_type_id: string; name: string; quantity: number; unit_price_cents: number }[];
  site: string;
  cancelPath: string;
  /** Save the card on a Stripe customer, for a later deposit hold (Festive Closet). */
  saveCard?: boolean;
};

/** Records a pending order and opens a Stripe Checkout page for it. Stripe's webhook marks it paid. */
export async function startCheckout(input: CheckoutInput) {
  const stripe = getStripe();
  const db = createAdminClient();
  const subtotal = input.items.reduce((sum, i) => sum + i.unitCents * i.quantity, 0);
  const fee = serviceFeeCents(subtotal);
  const expires = new Date(Date.now() + CHECKOUT_MINUTES * 60_000);

  const { data: order, error } = await db
    .from("orders")
    .insert({
      kind: input.kind,
      buyer_id: input.buyer.id,
      buyer_name: input.buyer.display_name.slice(0, 80),
      seller_id: input.sellerId,
      event_id: input.links.event_id ?? null,
      booking_id: input.links.booking_id ?? null,
      ...(input.links.closet_order_id ? { closet_order_id: input.links.closet_order_id } : {}),
      description: input.description.slice(0, 300),
      subtotal_cents: subtotal,
      fee_cents: fee,
      total_cents: subtotal + fee,
      stripe_account_id: input.sellerAccount,
      status: "pending",
      expires_at: expires.toISOString(),
    })
    .select("*")
    .single();
  if (error) throw error;
  if (input.ticketLines?.length) {
    const { error: lineErr } = await db.from("order_lines").insert(input.ticketLines.map((l) => ({ ...l, order_id: order.id })));
    if (lineErr) throw lineErr;
  }

  const customer = input.saveCard ? await stripeCustomerFor(input.buyer) : undefined;
  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      // Cards only (including Apple Pay and Google Pay), so every payment confirms right away.
      allowed_payment_method_types: ["card"],
      line_items: [
        ...input.items.map((i) => ({ quantity: i.quantity, price_data: { currency: "usd", unit_amount: i.unitCents, product_data: { name: i.name.slice(0, 200) } } })),
        { quantity: 1, price_data: { currency: "usd", unit_amount: fee, product_data: { name: "Milan service fee (6%)" } } },
      ],
      payment_intent_data: {
        application_fee_amount: fee,
        transfer_data: { destination: input.sellerAccount },
        on_behalf_of: input.sellerAccount,
        description: input.description.slice(0, 300),
        metadata: { order_id: order.id, kind: input.kind },
        ...(customer ? { setup_future_usage: "off_session" as const } : {}),
      },
      ...(customer ? { customer } : { customer_email: input.buyer.email ?? undefined }),
      client_reference_id: order.id,
      metadata: { order_id: order.id, kind: input.kind },
      success_url: `${input.site}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${input.site}${input.cancelPath}`,
      expires_at: Math.floor(expires.getTime() / 1000),
    },
    { idempotencyKey: `checkout-${order.id}` },
  );
  await db.from("orders").update({ stripe_checkout_session_id: session.id }).eq("id", order.id);
  return { order, url: session.url! };
}

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------

/**
 * Refunds what's left on an order, including Milan's fee, and takes the money
 * back from the seller's account. The charge.refunded webhook updates the records.
 */
export async function refundOrder(order: Order, { reason, requestedBy }: { reason: string; requestedBy: string | null }) {
  const remaining = order.total_cents - order.refunded_cents;
  if (!order.stripe_payment_intent_id || remaining <= 0 || !["paid", "partially_refunded"].includes(order.status)) {
    throw new Error("This order can't be refunded.");
  }
  const refund = await getStripe().refunds.create(
    {
      payment_intent: order.stripe_payment_intent_id,
      amount: remaining,
      reverse_transfer: true,
      refund_application_fee: true,
      reason: "requested_by_customer",
      metadata: { order_id: order.id, reason: reason.slice(0, 300) },
    },
    { idempotencyKey: `refund-${order.id}-${order.refunded_cents}` },
  );
  await createAdminClient().from("refunds").insert({ order_id: order.id, stripe_refund_id: refund.id, amount_cents: remaining, reason: reason.slice(0, 300), requested_by: requestedBy });
  return refund;
}

// ---------------------------------------------------------------------------
// Webhooks: the source of truth for what's paid and refunded
// ---------------------------------------------------------------------------

export type Fulfillment = {
  closetPaid?: (order: Order, session: Stripe.Checkout.Session) => Promise<void>;
  closetExpired?: (order: Order) => Promise<void>;
  closetRefunded?: (order: Order) => Promise<void>;
  paymentIntent?: (event: Stripe.Event) => Promise<void>;
  afterPaid?: (order: Order) => Promise<void>;
  afterRefund?: (order: Order) => Promise<void>;
};

export async function handleStripeEvent(event: Stripe.Event, hooks: Fulfillment = {}) {
  const db = createAdminClient();

  // Process each event once, even if Stripe delivers it again.
  const { data: seen } = await db.from("stripe_events").select("processed_at").eq("id", event.id).maybeSingle();
  if (seen?.processed_at) return "duplicate";
  if (!seen) await db.from("stripe_events").insert({ id: event.id, type: event.type });

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status !== "paid") break;
      const order = await orderFor(session.metadata?.order_id);
      if (!order || (order.status !== "pending" && order.status !== "expired")) break;
      const pi = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);
      const { data: paid } = await db
        .from("orders")
        .update({ status: "paid", paid_at: new Date().toISOString(), stripe_payment_intent_id: pi })
        .eq("id", order.id)
        .in("status", ["pending", "expired"])
        .select("*")
        .single();
      if (!paid) break;
      if (paid.kind === "ticket") await fulfillTickets(paid);
      if (paid.kind === "booking") await fulfillBooking(paid);
      if (paid.kind === "closet") await hooks.closetPaid?.(paid, session);
      await hooks.afterPaid?.(paid);
      break;
    }
    case "checkout.session.expired": {
      const session = event.data.object as Stripe.Checkout.Session;
      const order = await orderFor(session.metadata?.order_id);
      if (!order || order.status !== "pending") break;
      await db.from("orders").update({ status: "expired" }).eq("id", order.id).eq("status", "pending");
      if (order.kind === "closet") await hooks.closetExpired?.(order);
      break;
    }
    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (!pi) break;
      const { data: order } = await db.from("orders").select("*").eq("stripe_payment_intent_id", pi).maybeSingle();
      if (!order) {
        await hooks.paymentIntent?.(event);
        break;
      }
      const refunded = Math.min(charge.amount_refunded, order.total_cents);
      const full = refunded >= order.total_cents;
      const { data: updated } = await db
        .from("orders")
        .update({ refunded_cents: refunded, status: full ? "refunded" : "partially_refunded", refunded_at: new Date().toISOString() })
        .eq("id", order.id)
        .select("*")
        .single();
      if (full && updated) {
        if (order.kind === "ticket") await db.from("tickets").update({ status: "refunded" }).eq("order_id", order.id);
        if (order.kind === "booking" && order.booking_id) {
          await db.from("bookings").update({ status: "refunded", cancelled_at: new Date().toISOString() }).eq("id", order.booking_id).in("status", ["paid", "cancelled", "accepted"]);
        }
        if (order.kind === "closet") await hooks.closetRefunded?.(updated);
        await hooks.afterRefund?.(updated);
      }
      break;
    }
    case "account.updated":
      await updatePayoutFlags(event.data.object as Stripe.Account);
      break;
    case "payment_intent.amount_capturable_updated":
    case "payment_intent.canceled":
    case "payment_intent.succeeded":
    case "payment_intent.payment_failed":
      await hooks.paymentIntent?.(event);
      break;
  }

  await db.from("stripe_events").update({ processed_at: new Date().toISOString() }).eq("id", event.id);
  return "processed";
}

async function orderFor(id: string | undefined) {
  if (!id) return null;
  const { data } = await createAdminClient().from("orders").select("*").eq("id", id).maybeSingle();
  return data;
}

/** Issues tickets for a paid order, unless the event sold out or was cancelled meanwhile (then it refunds). */
async function fulfillTickets(order: Order) {
  const db = createAdminClient();
  const [{ data: lines }, { data: event }] = await Promise.all([
    db.from("order_lines").select("*").eq("order_id", order.id),
    db.from("events").select("id, status").eq("id", order.event_id!).maybeSingle(),
  ]);
  if (!lines?.length || !event) return;
  if (event.status !== "approved") {
    await refundOrder(order, { reason: "The event was cancelled before your payment went through.", requestedBy: null });
    return;
  }
  for (const line of lines) {
    const [{ data: type }, { count }] = await Promise.all([
      db.from("ticket_types").select("capacity").eq("id", line.ticket_type_id).single(),
      db.from("tickets").select("id", { count: "exact", head: true }).eq("ticket_type_id", line.ticket_type_id).neq("status", "refunded"),
    ]);
    if (!type || (count ?? 0) + line.quantity > type.capacity) {
      await refundOrder(order, { reason: "Those tickets sold out before your payment went through.", requestedBy: null });
      return;
    }
  }
  const tickets = lines.flatMap((line) =>
    Array.from({ length: line.quantity }, () => ({
      order_id: order.id,
      event_id: order.event_id!,
      ticket_type_id: line.ticket_type_id,
      holder_id: order.buyer_id,
      code: ticketCode(),
    })),
  );
  const { error } = await db.from("tickets").insert(tickets);
  if (error) throw error;
}

/** Confirms a booking once it's paid, or refunds if it was cancelled meanwhile. */
async function fulfillBooking(order: Order) {
  const db = createAdminClient();
  const { data: booking } = await db.from("bookings").select("id, status").eq("id", order.booking_id!).maybeSingle();
  if (booking?.status === "accepted") {
    await db.from("bookings").update({ status: "paid" }).eq("id", booking.id);
  } else {
    await refundOrder(order, { reason: "The booking was cancelled before your payment went through.", requestedBy: null });
  }
}

export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
}
