import { HttpError, handle } from "@/lib/api";
import { todayInSeattle } from "@/lib/events";
import { CANCEL_WINDOW_DAYS, daysUntil, refundOrder } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cancels a paid booking with a full refund. The customer can up to 7 days
 * before the event; the vendor and admins can until it's completed.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/bookings/[id]/cancel">) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    const { id } = await params;
    const { reason } = (await request.json().catch(() => ({}))) as { reason?: string };
    const db = createAdminClient();
    const { data: booking } = await db.from("bookings").select("*").eq("id", id).maybeSingle();
    if (!booking) throw new HttpError(404, "Booking not found.");
    const { data: vendor } = await db.from("vendors").select("owner_id").eq("id", booking.vendor_id).single();
    const isCustomer = booking.customer_id === viewer.id;
    const isVendor = vendor?.owner_id === viewer.id;
    const isAdmin = viewer.role === "admin";
    if (!isCustomer && !isVendor && !isAdmin) throw new HttpError(404, "Booking not found.");
    if (booking.status !== "paid") throw new HttpError(400, "Only paid bookings are cancelled here.");
    if (isCustomer && !isVendor && !isAdmin && daysUntil(booking.event_date, todayInSeattle()) < CANCEL_WINDOW_DAYS) {
      throw new HttpError(400, `Paid bookings can be cancelled up to ${CANCEL_WINDOW_DAYS} days before the event. Contact the vendor.`);
    }
    const { data: order } = await db.from("orders").select("*").eq("booking_id", booking.id).in("status", ["paid", "partially_refunded"]).maybeSingle();
    if (!order) throw new HttpError(400, "No payment found for this booking.");
    const who = isCustomer ? "the customer" : isVendor ? "the vendor" : "Milan";
    await db
      .from("bookings")
      .update({ cancel_reason: reason?.trim().slice(0, 500) || `Cancelled by ${who}`, cancelled_by: viewer.id, cancelled_at: new Date().toISOString() })
      .eq("id", booking.id);
    await refundOrder(order, { reason: `Booking cancelled by ${who}`, requestedBy: viewer.id });
    return { ok: true };
  });
}
