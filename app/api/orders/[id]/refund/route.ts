import { HttpError, handle } from "@/lib/api";
import { todayInSeattle } from "@/lib/events";
import { CANCEL_WINDOW_DAYS, daysUntil, refundOrder } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Refunds a ticket order: the buyer can, up to 7 days before the event; the
 * organizer and admins can any time. Admins can refund any order.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/orders/[id]/refund">) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    const { id } = await params;
    const { reason } = (await request.json().catch(() => ({}))) as { reason?: string };
    const db = createAdminClient();
    const { data: order } = await db.from("orders").select("*").eq("id", id).maybeSingle();
    if (!order) throw new HttpError(404, "Order not found.");
    const isAdmin = viewer.role === "admin";
    const isSeller = order.seller_id === viewer.id;
    const isBuyer = order.buyer_id === viewer.id;
    if (!isAdmin) {
      if (order.kind !== "ticket") throw new HttpError(403, "Use the booking or rental page to cancel this.");
      if (!isBuyer && !isSeller) throw new HttpError(404, "Order not found.");
      if (isBuyer && !isSeller) {
        const { data: event } = await db.from("events").select("event_date").eq("id", order.event_id!).single();
        if (!event || daysUntil(event.event_date, todayInSeattle()) < CANCEL_WINDOW_DAYS) {
          throw new HttpError(400, `Tickets can be refunded up to ${CANCEL_WINDOW_DAYS} days before the event. Contact the organizer.`);
        }
      }
    }
    await refundOrder(order, { reason: reason?.trim() || (isBuyer ? "Cancelled by the buyer" : isAdmin ? "Refunded by Milan" : "Refunded by the organizer"), requestedBy: viewer.id });
    return { ok: true };
  });
}
