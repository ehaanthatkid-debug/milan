import { HttpError, handle } from "@/lib/api";
import { notifyEventCancelled } from "@/lib/notify";
import { refundOrder } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

/** The organizer (or an admin) cancels an event; everyone who bought tickets through Milan is refunded. */
export async function POST(request: Request, { params }: RouteContext<"/api/events/[id]/cancel">) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    const { id } = await params;
    const { reason } = (await request.json().catch(() => ({}))) as { reason?: string };
    const db = createAdminClient();
    const { data: event } = await db.from("events").select("id, organizer_id, status").eq("id", id).maybeSingle();
    if (!event || (event.organizer_id !== viewer.id && viewer.role !== "admin")) throw new HttpError(404, "Event not found.");
    if (event.status === "cancelled") throw new HttpError(400, "This event is already cancelled.");
    await db
      .from("events")
      .update({ status: "cancelled", review_note: (reason?.trim() || "The organizer cancelled this event.").slice(0, 500) })
      .eq("id", event.id);
    const { data: orders } = await db.from("orders").select("*").eq("event_id", event.id).in("status", ["paid", "partially_refunded"]);
    let refunded = 0;
    for (const order of orders ?? []) {
      await refundOrder(order, { reason: "The event was cancelled", requestedBy: viewer.id });
      refunded++;
    }
    await notifyEventCancelled(event.id);
    return { ok: true, refunded };
  });
}
