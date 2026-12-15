import { HttpError, handle } from "@/lib/api";
import { todayInSeattle } from "@/lib/events";
import { payoutAccount, siteUrl, startCheckout } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

/** Starts a Stripe Checkout for a booking the vendor accepted. */
export async function POST(request: Request) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    const { bookingId } = (await request.json()) as { bookingId?: string };
    const db = createAdminClient();
    const { data: booking } = await db.from("bookings").select("*").eq("id", bookingId ?? "").maybeSingle();
    if (!booking || booking.customer_id !== viewer.id) throw new HttpError(404, "Booking not found.");
    if (booking.status !== "accepted") throw new HttpError(400, "Only accepted bookings can be paid.");
    if (booking.price_cents < 100) throw new HttpError(400, "The vendor hasn't set a price yet.");
    if (booking.event_date < todayInSeattle()) throw new HttpError(400, "This booking's date has passed.");
    const { data: vendor } = await db.from("vendors").select("owner_id, business_name").eq("id", booking.vendor_id).single();
    if (!vendor) throw new HttpError(404, "Vendor not found.");
    const account = await payoutAccount(vendor.owner_id);
    if (!account?.charges_enabled) throw new HttpError(400, "The vendor is still setting up payments. Check back soon.");

    const { url } = await startCheckout({
      kind: "booking",
      buyer: viewer,
      sellerId: vendor.owner_id,
      sellerAccount: account.stripe_account_id,
      items: [{ name: `${vendor.business_name}: ${booking.service_name}`, unitCents: booking.price_cents, quantity: 1 }],
      description: `${booking.service_name} by ${vendor.business_name} on ${booking.event_date}`,
      links: { booking_id: booking.id },
      site: siteUrl(request),
      cancelPath: "/profile#bookings",
    });
    return { url };
  });
}
