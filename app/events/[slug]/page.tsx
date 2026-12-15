import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeInfo, CalendarDays, CheckCircle2, Clock, ExternalLink, HandHeart, Info, MapPin, Navigation, PencilLine, Smile, Ticket } from "lucide-react";
import { AgeBadge, EventCard, PriceLabel, SampleBadge } from "@/components/cards/EventCard";
import { BackLink, ShareButton } from "@/components/detail/DetailBits";
import { AddToCalendar } from "@/components/events/AddToCalendar";
import { FollowButton } from "@/components/events/FollowButton";
import { RsvpPanel } from "@/components/events/RsvpPanel";
import { TicketPurchase } from "@/components/events/TicketPurchase";
import { payoutAccount } from "@/lib/payments";
import { paymentsConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";
import { VenueMap } from "@/components/map/VenueMap";
import { Rail } from "@/components/ui/Rail";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { initialsOf } from "@/components/ui/UserAvatar";
import { LISTING_NOTICE, ageLabel, categoryMap, directionsUrl, eventImage, hhmm, isFree, mapsUrl, todayInSeattle, traditionMap, type EventListing } from "@/lib/events";
import {
  getApprovedEvents,
  getCategories,
  getEventBySlug,
  getMyFollows,
  getMyRsvps,
  getOrganizer,
  getRsvpCounts,
  getTraditions,
  getViewer,
} from "@/lib/queries";
import { formatLongDate, formatPrice, formatTime } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/events/[slug]">): Promise<Metadata> {
  const event = await getEventBySlug((await params).slug);
  if (!event) return {};
  return {
    title: event.is_sample ? `${event.title} (sample)` : event.title,
    description: event.summary || undefined,
    robots: event.status === "approved" ? undefined : { index: false },
  };
}

export default async function EventDetailPage({ params }: PageProps<"/events/[slug]">) {
  const event = await getEventBySlug((await params).slug);
  if (!event) notFound();

  const viewer = await getViewer();
  const live = event.status === "approved";
  const canEdit = !!viewer && (viewer.id === event.organizer_id || viewer.role === "admin") && !event.is_sample && event.status !== "cancelled";
  const [categories, traditions, counts, myRsvps, upcoming, organizer, follows] = await Promise.all([
    getCategories(),
    getTraditions(),
    getRsvpCounts([event.id]),
    getMyRsvps(viewer),
    getApprovedEvents({ limit: 40 }),
    getOrganizer(event.organizer_id),
    getMyFollows(viewer),
  ]);
  const cats = categoryMap(categories);
  const category = cats[event.category_id];
  const tradition = event.tradition_id ? traditionMap(traditions)[event.tradition_id] : undefined;
  const related = upcoming
    .filter((e) => e.id !== event.id)
    .sort((a, b) => Number(b.category_id === event.category_id) - Number(a.category_id === event.category_id))
    .slice(0, 6);
  const paragraphs = event.description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const time = event.end_time
    ? `${formatTime(hhmm(event.start_time))} – ${formatTime(hhmm(event.end_time))}`
    : formatTime(hhmm(event.start_time));
  const hasPin = event.lat != null && event.lng != null;

  // Tickets sold through Milan (part 3): on sale once payments are on, the organizer can take payouts, and the event is live.
  const sellsHere = event.ticketing === "milan";
  let ticketOptions: { id: string; name: string; description: string; price_cents: number; remaining: number }[] = [];
  let onSale = false;
  if (sellsHere) {
    const supabase = await createClient();
    const [{ data: types }, { data: availability }, account] = await Promise.all([
      supabase.from("ticket_types").select("*").eq("event_id", event.id).eq("active", true).order("sort_order"),
      supabase.rpc("ticket_availability", { target_event: event.id }),
      paymentsConfigured() && event.organizer_id ? payoutAccount(event.organizer_id) : null,
    ]);
    const left = Object.fromEntries((availability ?? []).map((a) => [a.ticket_type_id, Number(a.remaining)]));
    ticketOptions = (types ?? []).map((t) => ({ id: t.id, name: t.name, description: t.description, price_cents: t.price_cents, remaining: left[t.id] ?? 0 }));
    onSale = live && !!account?.charges_enabled && ticketOptions.length > 0 && event.event_date >= todayInSeattle();
  }

  return (
    <article className="mx-auto max-w-[1400px] px-4 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      <BackLink href="/events">All events</BackLink>

      {event.is_sample && (
        <Notice tone="ink">
          <strong>Sample listing.</strong> This shows how events look on Milan. It isn&apos;t a real event.
        </Notice>
      )}
      {event.status === "cancelled" && (
        <Notice tone="danger">
          <strong>This event was cancelled.</strong> {event.review_note ?? "Anyone who bought tickets through Milan is refunded automatically."}
        </Notice>
      )}
      {event.status === "pending" && (
        <Notice tone="gold">
          <strong>Waiting for review.</strong> Only you and Milan admins can see this page until it&apos;s approved.
        </Notice>
      )}
      {event.status === "rejected" && (
        <Notice tone="danger">
          <strong>Not approved.</strong> {event.review_note ? `Reason: ${event.review_note}` : "No reason was given."} Edit the event to send it
          for review again.
        </Notice>
      )}

      <header className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            {category && <span className="rounded-full bg-maroon px-3 py-1 text-xs font-semibold tracking-wide text-ivory">{category.name}</span>}
            {tradition && <span className="rounded-full border border-sand px-3 py-1 text-xs font-medium text-ink-soft">{tradition.name}</span>}
            {event.is_sample && <SampleBadge className="px-3 py-1 text-xs" />}
            <span className="rounded-full border border-sand px-3 py-1 text-xs font-medium text-ink-soft">
              <PriceLabel event={event} />
            </span>
            <AgeBadge group={event.age_group} className="px-3 text-xs ring-1 ring-sand" />
          </div>
          <h1 className="font-display mt-4 text-[2.4rem] leading-[1.02] text-balance text-ink sm:text-5xl lg:text-[4rem]">{event.title}</h1>
          {event.summary && <p className="mt-3 text-lg text-ink-soft sm:text-xl">{event.summary}</p>}
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <Link
              href={`/organizer/events/${event.id}/edit`}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-sand bg-white/60 px-4 text-sm font-medium text-ink transition-colors hover:border-maroon/30 hover:bg-white"
            >
              <PencilLine className="size-4" /> Edit
            </Link>
          )}
          {live && <ShareButton title={event.title} />}
        </div>
      </header>

      <div className="relative mt-7 aspect-[4/3] overflow-hidden rounded-[1.75rem] bg-ivory-200 sm:aspect-[16/9] lg:aspect-[21/9]">
        <Image src={eventImage(event)} alt={event.title} fill preload sizes="(min-width: 1400px) 1340px, 100vw" className="object-cover" />
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14">
        <div className="min-w-0">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Fact icon={<CalendarDays className="size-5" />} label="Date" value={formatLongDate(event.event_date)} />
            <Fact icon={<Clock className="size-5" />} label="Time" value={time} />
            <Fact icon={<MapPin className="size-5" />} label={event.city} value={event.venue_name} />
            <Fact icon={<Smile className="size-5" />} label="Age guidance" value={ageLabel(event)} />
          </div>

          <SourceCard event={event} />

          <div className="mt-6">
            <RsvpPanel
              eventId={event.id}
              slug={event.slug}
              live={live}
              signedIn={!!viewer}
              initialStatus={myRsvps[event.id] ?? null}
              initialCounts={counts[event.id] ?? { going: 0, interested: 0 }}
            />
          </div>

          {paragraphs.length > 0 && (
            <Reveal>
              <section className="mt-12">
                <h2 className="font-display text-3xl text-ink">About this event</h2>
                <div className="mt-4 space-y-4 text-[1.05rem] leading-relaxed whitespace-pre-line text-ink-soft">
                  {paragraphs.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
                {tradition && (
                  <p className="mt-5 inline-flex items-center gap-2 text-sm text-ink-mute">
                    <HandHeart className="size-4" /> Tradition: {tradition.name}
                  </p>
                )}
              </section>
            </Reveal>
          )}

          <Reveal>
            <section className="mt-12">
              <h2 className="font-display text-3xl text-ink">Venue</h2>
              <div className="mt-4 overflow-hidden rounded-[1.75rem] border border-sand/80 bg-white/60">
                {hasPin && (
                  <div className="h-60 sm:h-72">
                    <VenueMap lat={Number(event.lat)} lng={Number(event.lng)} label={event.venue_name} />
                  </div>
                )}
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-ink">{event.venue_name}</p>
                    <p className="mt-0.5 text-sm text-ink-soft">{event.address}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={mapsUrl(event)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-sand px-4 text-sm font-medium text-ink transition-colors hover:border-maroon/30 hover:text-maroon"
                    >
                      <MapPin className="size-4" /> Open in Maps
                    </a>
                    <a
                      href={directionsUrl(event)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-sand px-4 text-sm font-medium text-ink transition-colors hover:border-maroon/30 hover:text-maroon"
                    >
                      <Navigation className="size-4" /> Directions
                    </a>
                  </div>
                </div>
              </div>
            </section>
          </Reveal>

          <Reveal>
            <section className="mt-12">
              <h2 className="font-display text-3xl text-ink">Organizer</h2>
              <div className="mt-4 flex flex-col gap-4 rounded-[1.75rem] border border-sand/80 bg-white/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <span className="font-display grid size-14 shrink-0 place-items-center rounded-2xl bg-maroon text-lg font-semibold text-ivory">
                    {initialsOf(event.organizer_name)}
                  </span>
                  <div className="min-w-0">
                    {organizer ? (
                      <Link href={`/organizers/${organizer.slug}`} className="font-display text-xl text-ink hover:text-maroon">
                        {event.organizer_name}
                      </Link>
                    ) : (
                      <p className="font-display text-xl text-ink">{event.organizer_name}</p>
                    )}
                    <p className="mt-0.5 text-sm text-ink-mute">
                      {event.is_sample ? "Sample listing" : organizer ? `Listed by ${organizer.name}` : "Listed by the organizer"}
                    </p>
                  </div>
                </div>
                {organizer && viewer?.id !== organizer.id && (
                  <FollowButton
                    organizerId={organizer.id}
                    initialFollowing={follows.includes(organizer.id)}
                    signedIn={!!viewer}
                    returnTo={`/events/${event.slug}`}
                  />
                )}
              </div>
            </section>
          </Reveal>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-[1.75rem] border border-sand/80 bg-white/80 p-5 shadow-card sm:p-6">
            <p className="text-xs font-semibold tracking-[0.16em] text-gold-deep uppercase">Tickets</p>
            <p className="font-display mt-1 text-3xl text-ink">{isFree(event) ? "Free" : `From ${formatPrice(Number(event.price))}`}</p>
            {sellsHere ? (
              <div className="mt-4">
                {onSale ? (
                  <TicketPurchase eventId={event.id} slug={event.slug} options={ticketOptions} signedIn={!!viewer} />
                ) : (
                  <p className="text-sm text-ink-soft">{event.status === "cancelled" ? "This event was cancelled." : "Tickets go on sale here soon."}</p>
                )}
              </div>
            ) : event.ticket_url ? (
              <a
                href={event.ticket_url}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-maroon px-6 font-medium text-ivory transition-colors hover:bg-maroon-deep"
              >
                <Ticket className="size-4" /> {isFree(event) ? "Register with the organizer" : "Get tickets from the organizer"}
                <ExternalLink className="size-4 opacity-70" />
              </a>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                {isFree(event) ? "No ticket needed. RSVP so the organizer knows you're coming." : "Tickets are sold by the organizer."}
              </p>
            )}
            <p className="mt-4 flex gap-2 rounded-xl bg-ivory-100 p-3 text-xs leading-relaxed text-ink-soft ring-1 ring-sand/70">
              <Info className="mt-0.5 size-3.5 shrink-0 text-maroon" />
              {sellsHere
                ? `Milan sells tickets for this event on behalf of ${event.organizer_name}, adding a 6% service fee. Refunds are available up to 7 days before the event; after that, contact the organizer.`
                : LISTING_NOTICE}
            </p>
            <div className="mt-5 border-t border-sand/80 pt-5">
              <p className="text-sm font-semibold text-ink">Add to your calendar</p>
              <div className="mt-3">
                <AddToCalendar event={event} />
              </div>
            </div>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="mt-20 lg:mt-28">
          <Reveal>
            <SectionHeading
              eyebrow="Keep exploring"
              title={
                <>
                  More events <em>coming up</em>
                </>
              }
            />
          </Reveal>
          <Rail label="Related events" className="mt-10" itemClassName="w-[82vw] sm:w-[360px] lg:w-[380px]">
            {related.map((e) => (
              <EventCard key={e.id} event={e} category={cats[e.category_id]} />
            ))}
          </Rail>
        </section>
      )}
    </article>
  );
}

/** Where the listing came from and when Milan last checked it, so people can confirm details. */
function SourceCard({ event }: { event: EventListing }) {
  return (
    <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-sand/80 bg-white/60 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-leaf-soft text-leaf">
          {event.checked_on ? <CheckCircle2 className="size-5" /> : <BadgeInfo className="size-5" />}
        </span>
        <div className="min-w-0 text-sm">
          <p className="font-medium text-ink">
            {event.is_sample ? "Sample listing: there's no official source" : "Official source"}
          </p>
          <p className="text-ink-mute">
            {event.checked_on ? `Checked on ${formatLongDate(event.checked_on)}` : event.is_sample ? "Not a real event" : "Not checked yet"}
          </p>
        </div>
      </div>
      {event.source_url && (
        <a
          href={event.source_url}
          target="_blank"
          rel="noopener noreferrer nofollow ugc"
          className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-full border border-sand bg-white px-4 text-sm font-medium text-ink transition-colors hover:border-maroon/30 hover:text-maroon sm:self-auto"
        >
          View the organizer&apos;s page <ExternalLink className="size-4" />
        </a>
      )}
    </div>
  );
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-sand/80 bg-white/60 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-maroon-soft text-maroon">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-wider text-ink-mute uppercase">{label}</p>
        <p className="mt-0.5 font-medium text-ink">{value}</p>
      </div>
    </div>
  );
}

function Notice({ tone, children }: { tone: "ink" | "gold" | "danger"; children: React.ReactNode }) {
  const tones = {
    ink: "border-ink/15 bg-ink/[0.04] text-ink",
    gold: "border-gold/40 bg-saffron-soft text-maroon-ink",
    danger: "border-danger/30 bg-danger/[0.06] text-danger",
  };
  return <p className={`mt-5 rounded-2xl border px-4 py-3 text-sm leading-relaxed ${tones[tone]}`}>{children}</p>;
}
