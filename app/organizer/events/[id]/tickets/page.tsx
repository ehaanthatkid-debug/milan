import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, Landmark } from "lucide-react";
import { BackLink } from "@/components/detail/DetailBits";
import { StatusBadge } from "@/components/organizer/StatusBadge";
import { TicketTypesEditor } from "@/components/organizer/TicketTypesEditor";
import { ApiButton } from "@/components/payments/ApiButton";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { payoutAccount } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { paymentsConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";
import { formatCents } from "@/lib/vendors";
import { formatShortDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Tickets and sales", robots: { index: false } };

const ORDER_LABEL: Record<string, string> = {
  pending: "In checkout",
  paid: "Paid",
  partially_refunded: "Partly refunded",
  refunded: "Refunded",
  expired: "Checkout expired",
  failed: "Failed",
};

export default async function EventTicketsPage({ params }: PageProps<"/organizer/events/[id]/tickets">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/sign-in?next=/organizer/events/${id}/tickets`);
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("id, slug, title, status, ticketing, event_date, organizer_id").eq("id", id).maybeSingle();
  if (!event || (event.organizer_id !== viewer.id && viewer.role !== "admin")) notFound();

  const configured = paymentsConfigured();
  const [{ data: types }, { data: availability }, { data: orders }, account] = await Promise.all([
    supabase.from("ticket_types").select("*").eq("event_id", event.id).order("sort_order"),
    supabase.rpc("ticket_availability", { target_event: event.id }),
    supabase.from("orders").select("*").eq("event_id", event.id).neq("status", "expired").order("created_at", { ascending: false }),
    configured && event.organizer_id ? payoutAccount(event.organizer_id) : null,
  ]);
  const avail = Object.fromEntries((availability ?? []).map((a) => [a.ticket_type_id, { sold: Number(a.sold), held: Number(a.held), remaining: Number(a.remaining) }]));
  const paid = (orders ?? []).filter((o) => o.status === "paid" || o.status === "partially_refunded");
  const gross = paid.reduce((sum, o) => sum + o.subtotal_cents - Math.max(0, o.refunded_cents - o.fee_cents), 0);
  const ticketsSold = Object.values(avail).reduce((sum, a) => sum + a.sold, 0);

  return (
    <section className="mx-auto max-w-[1000px] px-4 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      <BackLink href="/organizer">Your events</BackLink>
      <Eyebrow className="mt-6">Tickets and sales</Eyebrow>
      <h1 className="font-display mt-3 text-[2.2rem] leading-[1.05] text-ink sm:text-5xl">{event.title}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
        <StatusBadge status={event.status} /> {formatShortDate(event.event_date)} ·{" "}
        <Link href={`/events/${event.slug}`} className="font-medium text-maroon hover:underline">
          View event page
        </Link>
      </div>

      {event.ticketing !== "milan" ? (
        <p className="mt-8 rounded-2xl bg-ivory-100 p-5 text-ink-soft ring-1 ring-sand/70">
          This event is listed only; tickets aren&apos;t sold through Milan.{" "}
          <Link href={`/organizer/events/${event.id}/edit`} className="font-medium text-maroon underline">
            Edit the event
          </Link>{" "}
          and choose &quot;Sell tickets through Milan&quot; to start selling here.
        </p>
      ) : (
        <>
          {!configured ? (
            <Banner>Payments aren&apos;t switched on for Milan yet. You can set up ticket types now; they go on sale once payments open.</Banner>
          ) : !account?.charges_enabled ? (
            <Banner>
              Tickets can&apos;t go on sale until you{" "}
              <Link href="/payouts" className="font-medium underline">
                set up payouts
              </Link>
              .
            </Banner>
          ) : event.status !== "approved" ? (
            <Banner>Tickets go on sale when an admin approves the event.</Banner>
          ) : null}

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Tickets sold" value={String(ticketsSold)} />
            <Stat label="Your sales (before payouts)" value={formatCents(gross)} />
            <Stat label="Paid orders" value={String(paid.length)} />
          </div>

          <h2 className="font-display mt-10 text-2xl text-ink">Ticket types</h2>
          <p className="mt-1 text-sm text-ink-soft">Buyers pay your price plus Milan&apos;s 6% fee. Your full price goes to your Stripe account.</p>
          <div className="mt-4">
            <TicketTypesEditor eventId={event.id} types={types ?? []} availability={avail} />
          </div>

          <h2 className="font-display mt-12 text-2xl text-ink">Orders</h2>
          {!orders?.length ? (
            <p className="mt-2 text-ink-soft">No orders yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-2xl border border-sand/80 bg-white/70">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="border-b border-sand/80 text-xs tracking-wider text-ink-mute uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Buyer</th>
                    <th className="px-4 py-3 font-semibold">Tickets</th>
                    <th className="px-4 py-3 font-semibold">Your price</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand/60">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 text-ink">{o.buyer_name || "Buyer"}</td>
                      <td className="px-4 py-3 text-ink-soft">{o.description.split(" for ")[0]}</td>
                      <td className="px-4 py-3 text-ink">{formatCents(o.subtotal_cents)}</td>
                      <td className="px-4 py-3 text-ink-soft">{ORDER_LABEL[o.status]}</td>
                      <td className="px-4 py-3 text-right">
                        {(o.status === "paid" || o.status === "partially_refunded") && (
                          <ApiButton endpoint={`/api/orders/${o.id}/refund`} variant="quiet" className="h-9" confirm={`Refund ${o.buyer_name || "this buyer"} in full? Their tickets stop working.`}>
                            Refund
                          </ApiButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {event.status !== "cancelled" && (
        <div className="mt-12 rounded-2xl border border-danger/25 bg-danger/[0.04] p-5">
          <p className="flex items-center gap-2 font-semibold text-danger">
            <AlertTriangle className="size-4" /> Cancel this event
          </p>
          <p className="mt-1 text-sm text-ink-soft">The event page shows it&apos;s cancelled, and everyone who bought tickets through Milan is refunded in full. This can&apos;t be undone.</p>
          <div className="mt-3">
            <ApiButton endpoint={`/api/events/${event.id}/cancel`} variant="danger" askReason="Cancel the event? Everyone with tickets is refunded. Add a short note people will see (optional).">
              Cancel event and refund everyone
            </ApiButton>
          </div>
        </div>
      )}
    </section>
  );
}

function Banner({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-6 flex items-start gap-2 rounded-2xl border border-gold/40 bg-saffron-soft px-4 py-3 text-sm text-maroon-ink">
      <Landmark className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-sand/80 bg-white/70 p-4">
      <p className="text-xs font-semibold tracking-wider text-ink-mute uppercase">{label}</p>
      <p className="font-display mt-1 text-2xl text-ink">{value}</p>
    </div>
  );
}
