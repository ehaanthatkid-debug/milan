import { HttpError, handle } from "@/lib/api";
import { notifyBooking, notifyReviewed, sendWelcome } from "@/lib/notify";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

type Body =
  | { type: "welcome" }
  | { type: "booking"; id: string }
  | { type: "reviewed"; kind: "event" | "vendor" | "listing" | "organizer_request"; id: string };

/**
 * Sends the transactional email for something the visitor just did in the
 * browser (a booking step or an admin decision). It checks the visitor is
 * part of it, then emails the other person based on what's in the database.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    const body = (await request.json()) as Body;
    if (body.type === "welcome") {
      await sendWelcome(viewer.id);
      return { ok: true };
    }
    if (body.type === "booking") {
      const db = createAdminClient();
      const { data: b } = await db.from("bookings").select("customer_id, vendor_id").eq("id", body.id).maybeSingle();
      const { data: v } = b ? await db.from("vendors").select("owner_id").eq("id", b.vendor_id).single() : { data: null };
      if (!b || (b.customer_id !== viewer.id && v?.owner_id !== viewer.id && viewer.role !== "admin")) throw new HttpError(404, "Not found.");
      await notifyBooking(body.id);
      return { ok: true };
    }
    if (body.type === "reviewed") {
      if (viewer.role !== "admin") throw new HttpError(403, "Admins only.");
      await notifyReviewed(body.kind, body.id);
      return { ok: true };
    }
    throw new HttpError(400, "Unknown notification.");
  });
}
