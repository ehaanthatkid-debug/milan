import { HttpError, handle } from "@/lib/api";
import { todayInSeattle } from "@/lib/events";
import { payoutAccount, siteUrl, startCheckout } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

/** Starts a Stripe Checkout for tickets to an event the organizer sells through Milan. */
export async function POST(request: Request) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in to buy tickets.");
    const body = (await request.json()) as { eventId?: string; lines?: { ticketTypeId: string; quantity: number }[] };
    const wanted = (body.lines ?? []).filter((l) => Number.isInteger(l.quantity) && l.quantity > 0);
    if (!body.eventId || wanted.length === 0) throw new HttpError(400, "Choose at least one ticket.");
    if (wanted.some((l) => l.quantity > 10)) throw new HttpError(400, "You can buy up to 10 of each ticket at a time.");

    const db = createAdminClient();
    const { data: event } = await db.from("events").select("id, slug, title, status, ticketing, event_date, organizer_id").eq("id", body.eventId).maybeSingle();
    if (!event || event.status !== "approved" || event.ticketing !== "milan" || !event.organizer_id) throw new HttpError(400, "Tickets for this event aren't on sale through Milan.");
    if (event.event_date < todayInSeattle()) throw new HttpError(400, "This event has already happened.");
    if (event.organizer_id === viewer.id) throw new HttpError(400, "You can't buy tickets to your own event.");
    const account = await payoutAccount(event.organizer_id);
    if (!account?.charges_enabled) throw new HttpError(400, "The organizer is still setting up payments. Check back soon.");

    const [{ data: types }, { data: availability }] = await Promise.all([
      db.from("ticket_types").select("*").eq("event_id", event.id).eq("active", true),
      db.rpc("ticket_availability", { target_event: event.id }),
    ]);
    const left = Object.fromEntries((availability ?? []).map((a) => [a.ticket_type_id, Number(a.remaining)]));
    const lines = wanted.map((w) => {
      const t = types?.find((x) => x.id === w.ticketTypeId);
      if (!t) throw new HttpError(400, "One of those tickets isn't available.");
      if ((left[t.id] ?? 0) < w.quantity) throw new HttpError(409, `Only ${left[t.id] ?? 0} ${t.name} tickets are left.`);
      return { ticket_type_id: t.id, name: t.name, quantity: w.quantity, unit_price_cents: t.price_cents };
    });

    const { url } = await startCheckout({
      kind: "ticket",
      buyer: viewer,
      sellerId: event.organizer_id,
      sellerAccount: account.stripe_account_id,
      items: lines.map((l) => ({ name: `${event.title}: ${l.name}`, unitCents: l.unit_price_cents, quantity: l.quantity })),
      description: `${lines.map((l) => `${l.quantity} x ${l.name}`).join(", ")} for ${event.title}`,
      links: { event_id: event.id },
      ticketLines: lines,
      site: siteUrl(request),
      cancelPath: `/events/${event.slug}`,
    });
    return { url };
  });
}
