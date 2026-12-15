import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus, CheckCircle2, Clock3, Eye, PencilLine, Ticket } from "lucide-react";
import { DeleteEventButton } from "@/components/organizer/DeleteEventButton";
import { OrganizerRequestForm } from "@/components/organizer/OrganizerRequestForm";
import { StatusBadge } from "@/components/organizer/StatusBadge";
import { ButtonLink } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { EmptyState } from "@/components/ui/States";
import { EVENT_COLUMNS, eventImage, hhmm, type EventListing } from "@/lib/events";
import { getOrganizer, getViewer } from "@/lib/queries";
import { OrganizerPageForm } from "@/components/organizer/OrganizerPageForm";
import { createClient } from "@/lib/supabase/server";
import { formatShortDate, formatTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Organizer", robots: { index: false } };

export default async function OrganizerPage({ searchParams }: PageProps<"/organizer">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/organizer");
  const saved = (await searchParams).saved;
  const supabase = await createClient();
  const canOrganize = viewer.role === "organizer" || viewer.role === "admin";

  if (!canOrganize) {
    const { data: requests } = await supabase
      .from("organizer_requests")
      .select("status, organization_name, created_at")
      .eq("user_id", viewer.id)
      .order("created_at", { ascending: false })
      .limit(1);
    const latest = requests?.[0];
    return (
      <section className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 lg:pt-12">
        <Eyebrow>List with Milan</Eyebrow>
        <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">
          Share your event with <em className="text-maroon">the community</em>
        </h1>
        <p className="mt-4 text-lg text-ink-soft">
          Listing is free. Organizers are approved once, and every event is reviewed before it goes live.
        </p>
        <div className="mt-8">
          {latest?.status === "pending" ? (
            <div className="flex gap-4 rounded-[1.75rem] border border-gold/40 bg-saffron-soft/70 p-6">
              <Clock3 className="mt-1 size-6 shrink-0 text-gold-deep" />
              <div>
                <p className="font-display text-2xl text-ink">Your request is waiting for review</p>
                <p className="mt-1 text-ink-soft">
                  You asked to organize as <strong>{latest.organization_name}</strong>. Once an admin approves it, this page
                  turns into your organizer dashboard.
                </p>
              </div>
            </div>
          ) : (
            <>
              {latest?.status === "declined" && (
                <p className="mb-4 rounded-2xl border border-danger/30 bg-danger/[0.06] px-4 py-3 text-sm text-danger">
                  Your last request wasn&apos;t approved. You can send a new one with more detail about your group.
                </p>
              )}
              <OrganizerRequestForm defaultName={viewer.organization_name ?? ""} />
            </>
          )}
        </div>
      </section>
    );
  }

  const [{ data }, organizerPage] = await Promise.all([
    supabase.from("events").select(EVENT_COLUMNS).eq("organizer_id", viewer.id).order("event_date", { ascending: false }),
    getOrganizer(viewer.id),
  ]);
  const events = (data ?? []) as EventListing[];

  return (
    <section className="mx-auto max-w-[1100px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-12">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Eyebrow>Organizer</Eyebrow>
          <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">Your events</h1>
          <p className="mt-3 text-ink-soft">
            {viewer.organization_name ? `${viewer.organization_name} · ` : ""}Every event is reviewed before it goes live.
          </p>
        </div>
        <ButtonLink href="/organizer/new" size="lg">
          <CalendarPlus className="size-4" /> Submit an event
        </ButtonLink>
      </div>

      {saved && (
        <p className="mt-6 flex items-center gap-2 rounded-2xl border border-leaf/30 bg-leaf-soft px-4 py-3 text-sm text-leaf">
          <CheckCircle2 className="size-4 shrink-0" /> Sent for review. You&apos;ll see the status change here once an admin looks at it.
        </p>
      )}

      <div className="mt-8 space-y-3">
        {events.length === 0 ? (
          <EmptyState
            icon={<CalendarPlus className="size-7" strokeWidth={1.6} />}
            title="No events yet"
            description="Submit your first event. It goes live after an admin approves it."
            action={<ButtonLink href="/organizer/new">Submit an event</ButtonLink>}
          />
        ) : (
          events.map((e) => (
            <div key={e.id} className="flex flex-col gap-4 rounded-3xl border border-sand/80 bg-white/70 p-3 sm:flex-row sm:items-center">
              <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-2xl bg-ivory-200 sm:w-44">
                <Image src={eventImage(e)} alt="" fill sizes="(min-width: 640px) 176px, 100vw" className="object-cover" />
              </div>
              <div className="min-w-0 flex-1 px-1 sm:px-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={e.status} />
                  <span className="text-sm text-ink-mute">
                    {formatShortDate(e.event_date)} · {formatTime(hhmm(e.start_time))}
                  </span>
                </div>
                <p className="font-display mt-1.5 truncate text-xl text-ink">{e.title}</p>
                <p className="truncate text-sm text-ink-soft">
                  {e.venue_name}, {e.city}
                </p>
                {e.status === "rejected" && e.review_note && <p className="mt-1.5 text-sm text-danger">Reason: {e.review_note}</p>}
              </div>
              <div className="flex shrink-0 flex-wrap gap-1 px-1 pb-1 sm:flex-col sm:items-end sm:px-2 sm:pb-0">
                <Link
                  href={`/events/${e.slug}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-ink/5 hover:text-ink"
                >
                  <Eye className="size-4" /> {e.status === "approved" ? "View" : "Preview"}
                </Link>
                <Link
                  href={`/organizer/events/${e.id}/edit`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-ink/5 hover:text-ink"
                >
                  <PencilLine className="size-4" /> Edit
                </Link>
                <Link
                  href={`/organizer/events/${e.id}/tickets`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-ink/5 hover:text-ink"
                >
                  <Ticket className="size-4" /> {e.ticketing === "milan" ? "Tickets & sales" : "Manage"}
                </Link>
                <DeleteEventButton id={e.id} title={e.title} imagePath={e.image_path} />
              </div>
            </div>
          ))
        )}
      </div>

      {organizerPage && (
        <div className="mt-12 rounded-[1.75rem] border border-sand/80 bg-white/70 p-5 sm:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl text-ink">Your public page</h2>
            <Link href={`/organizers/${organizerPage.slug}`} className="text-sm font-medium text-maroon hover:underline">
              View your page
            </Link>
          </div>
          <p className="mt-1 text-sm text-ink-soft">People can follow you from here and from each of your events.</p>
          <div className="mt-5">
            <OrganizerPageForm organizer={organizerPage} />
          </div>
        </div>
      )}
    </section>
  );
}
