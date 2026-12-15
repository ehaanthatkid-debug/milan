import { HttpError, handle } from "@/lib/api";
import { addDays, todayInSeattle } from "@/lib/events";
import { payoutAccount, siteUrl, startCheckout } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { GARMENT_LABEL } from "@/lib/closet";

/** Starts checkout to rent (for chosen dates) or buy an outfit from the Festive Closet. */
export async function POST(request: Request) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    const body = (await request.json()) as { listingId?: string; kind?: "rental" | "purchase"; startDate?: string; handoff?: "pickup" | "shipping"; shippingAddress?: string };
    const db = createAdminClient();
    const { data: listing } = await db.from("closet_listings").select("*").eq("id", body.listingId ?? "").maybeSingle();
    if (!listing || listing.status !== "approved") throw new HttpError(404, "This outfit isn't available.");
    if (listing.owner_id === viewer.id) throw new HttpError(400, "You can't rent or buy your own outfit.");
    const kind = body.kind === "purchase" ? "purchase" : "rental";
    if (kind === "rental" && !(listing.mode === "rent" || listing.mode === "both")) throw new HttpError(400, "This outfit is for sale only.");
    if (kind === "rental" && listing.sold) throw new HttpError(400, "This outfit has been sold.");
    if (kind === "purchase" && (!(listing.mode === "sell" || listing.mode === "both") || listing.sold)) throw new HttpError(400, "This outfit isn't for sale.");
    const handoff = body.handoff === "shipping" ? "shipping" : "pickup";
    if (handoff === "shipping" && !listing.allows_shipping) throw new HttpError(400, "This outfit is pickup only.");
    if (handoff === "pickup" && !listing.allows_pickup) throw new HttpError(400, "This outfit is shipping only.");
    const address = body.shippingAddress?.trim() ?? "";
    if (handoff === "shipping" && address.length < 10) throw new HttpError(400, "Add the full shipping address.");

    let start: string | null = null;
    let end: string | null = null;
    if (kind === "rental") {
      start = body.startDate ?? "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new HttpError(400, "Pick a start date.");
      // Leave time to arrange pickup or shipping.
      const earliest = addDays(todayInSeattle(), handoff === "shipping" ? 4 : 1);
      if (start < earliest) throw new HttpError(400, handoff === "shipping" ? "For shipping, start at least 4 days from today." : "Start tomorrow or later.");
      end = addDays(start, listing.rental_days! - 1);
    }

    if (kind === "purchase") {
      // Selling it out from under someone's upcoming rental isn't allowed.
      const { count } = await db
        .from("closet_orders")
        .select("id", { count: "exact", head: true })
        .eq("listing_id", listing.id)
        .eq("kind", "rental")
        .in("status", ["requested", "paid", "handed_off"]);
      if (count) throw new HttpError(409, "This outfit has upcoming rentals, so it can't be bought right now.");
    }

    const account = await payoutAccount(listing.owner_id);
    if (!account?.charges_enabled) throw new HttpError(400, "The owner is still setting up payments. Check back soon.");

    // Let go of this person's own abandoned checkouts first.
    await db.from("closet_orders").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("buyer_id", viewer.id).eq("status", "requested").lt("expires_at", new Date().toISOString());

    const price = kind === "rental" ? listing.rent_price_cents! : listing.sale_price_cents!;
    const shipping = handoff === "shipping" ? listing.shipping_cents : 0;
    const { data: co, error } = await db
      .from("closet_orders")
      .insert({
        listing_id: listing.id,
        listing_title: listing.title,
        buyer_id: viewer.id,
        buyer_name: viewer.display_name.slice(0, 80),
        seller_id: listing.owner_id,
        kind,
        start_date: start,
        end_date: end,
        handoff,
        shipping_address: handoff === "shipping" ? address.slice(0, 300) : null,
        price_cents: price,
        shipping_cents: shipping,
        deposit_cents: kind === "rental" ? listing.deposit_cents : 0,
        status: "requested",
        expires_at: new Date(Date.now() + 31 * 60_000).toISOString(),
      })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23P01") throw new HttpError(409, "Someone just booked some of those days. Pick different dates.");
      throw error;
    }

    try {
      const label = `${listing.title} (${GARMENT_LABEL[listing.garment_type]})`;
      const { url } = await startCheckout({
        kind: "closet",
        buyer: viewer,
        sellerId: listing.owner_id,
        sellerAccount: account.stripe_account_id,
        items: [
          { name: kind === "rental" ? `Rental: ${label}, ${listing.rental_days} days from ${start}` : `Purchase: ${label}`, unitCents: price, quantity: 1 },
          ...(shipping ? [{ name: "Shipping", unitCents: shipping, quantity: 1 }] : []),
        ],
        description: kind === "rental" ? `Rental of ${listing.title}, ${start} to ${end}` : `Purchase of ${listing.title}`,
        links: { closet_order_id: co.id },
        site: siteUrl(request),
        cancelPath: `/closet/${listing.slug}`,
        saveCard: kind === "rental" && listing.deposit_cents > 0,
      });
      return { url };
    } catch (e) {
      await db.from("closet_orders").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", co.id);
      throw e;
    }
  });
}
