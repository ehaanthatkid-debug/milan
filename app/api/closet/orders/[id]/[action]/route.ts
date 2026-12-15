import { holdDeposit, releaseDeposit } from "@/lib/closet-payments";
import { notifyCloset } from "@/lib/notify";
import { HttpError, handle } from "@/lib/api";
import { payoutAccount, refundOrder } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Moves a Festive Closet order along:
 *   handoff  (seller) shipped or picked up; places the deposit hold on rentals
 *   return   (seller) the outfit came back fine; releases the deposit
 *   damage   (seller) the outfit came back damaged; keeps the hold for an admin to decide
 *   cancel   (buyer or seller, before handoff) full refund
 */
export async function POST(request: Request, { params }: RouteContext<"/api/closet/orders/[id]/[action]">) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    const { id, action } = await params;
    const { reason } = (await request.json().catch(() => ({}))) as { reason?: string };
    const db = createAdminClient();
    const { data: co } = await db.from("closet_orders").select("*").eq("id", id).maybeSingle();
    if (!co) throw new HttpError(404, "Order not found.");
    const isSeller = co.seller_id === viewer.id;
    const isBuyer = co.buyer_id === viewer.id;
    const isAdmin = viewer.role === "admin";
    if (!isSeller && !isBuyer && !isAdmin) throw new HttpError(404, "Order not found.");
    const now = new Date().toISOString();

    if (action === "handoff") {
      if (!isSeller && !isAdmin) throw new HttpError(403, "Only the owner marks it handed over.");
      if (co.status !== "paid") throw new HttpError(400, "Only paid orders can be handed over.");
      if (co.kind === "rental" && co.deposit_cents > 0 && co.deposit_status !== "held") {
        const account = await payoutAccount(co.seller_id);
        try {
          const pi = await holdDeposit(co, account!.stripe_account_id);
          if (pi.status !== "requires_capture") throw new Error(pi.status);
        } catch {
          await db.from("closet_orders").update({ deposit_status: "failed" }).eq("id", co.id);
          throw new HttpError(402, "The deposit hold on the renter's card didn't go through, so don't hand over the outfit yet. Milan has been told and will follow up.");
        }
      }
      await db.from("closet_orders").update({ status: co.kind === "purchase" ? "completed" : "handed_off", handed_off_at: now }).eq("id", co.id);
      await notifyCloset(co.id, "handed_off");
      return { ok: true };
    }

    if (action === "return" || action === "damage") {
      if (!isSeller && !isAdmin) throw new HttpError(403, "Only the owner confirms the return.");
      if (co.kind !== "rental" || co.status !== "handed_off") throw new HttpError(400, "Only rentals that were handed over can be returned.");
      if (action === "damage") {
        const note = reason?.trim() ?? "";
        if (note.length < 5) throw new HttpError(400, "Describe the damage so an admin can decide about the deposit.");
        await db.from("closet_orders").update({ status: "returned", returned_at: now, seller_note: note.slice(0, 500) }).eq("id", co.id);
        await notifyCloset(co.id, "damage_reported");
        return { ok: true };
      }
      const released = co.deposit_status !== "held";
      await db
        .from("closet_orders")
        .update({ status: released ? "deposit_released" : "returned", returned_at: now, ...(released ? { deposit_released_at: now } : {}) })
        .eq("id", co.id);
      if (!released) await releaseDeposit(co);
      else await notifyCloset(co.id, "deposit_released");
      return { ok: true };
    }

    if (action === "cancel") {
      if (co.status === "requested") {
        await db.from("closet_orders").update({ status: "cancelled", cancelled_at: now }).eq("id", co.id);
        return { ok: true };
      }
      if (co.status !== "paid") throw new HttpError(400, "Orders can be cancelled only before the outfit is handed over.");
      const { data: order } = await db.from("orders").select("*").eq("closet_order_id", co.id).in("status", ["paid", "partially_refunded"]).maybeSingle();
      if (!order) throw new HttpError(400, "No payment found for this order.");
      await refundOrder(order, { reason: reason?.trim() || `Cancelled by the ${isBuyer ? "renter" : isSeller ? "owner" : "Milan team"}`, requestedBy: viewer.id });
      return { ok: true };
    }

    throw new HttpError(404, "Unknown action.");
  });
}
