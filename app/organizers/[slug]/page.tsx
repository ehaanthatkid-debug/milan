import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarHeart, ExternalLink } from "lucide-react";
import { EventCard } from "@/components/cards/EventCard";
import { BackLink } from "@/components/detail/DetailBits";
import { FollowButton } from "@/components/events/FollowButton";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { EmptyState } from "@/components/ui/States";
import { initialsOf } from "@/components/ui/UserAvatar";
import { EVENT_COLUMNS, categoryMap, todayInSeattle, type EventListing } from "@/lib/events";
import { getCategories, getMyFollows, getOrganizerBySlug, getViewer } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/organizers/[slug]">): Promise<Metadata> {
  const organizer = await getOrganizerBySlug((await params).slug);
  return organizer ? { title: organizer.name, description: organizer.bio || undefined } : {};
}

export default async function OrganizerPage({ params }: PageProps<"/organizers/[slug]">) {
  const { slug } = await params;
  const organizer = await getOrganizerBySlug(slug);
  if (!organizer) notFound();

  const viewer = await getViewer();
  const supabase = await createClient();
  const [{ data }, categories, follows] = await Promise.all([
    supabase
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("organizer_id", organizer.id)
      .eq("status", "approved")
      .gte("event_date", todayInSeattle())
      .order("event_date")
      .order("start_time"),
    getCategories(),
    getMyFollows(viewer),
  ]);
  const events = (data ?? []) as EventListing[];
  const cats = categoryMap(categories);

  return (
    <section className="mx-auto max-w-[1400px] px-4 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      <BackLink href="/events">All events</BackLink>
      <div className="mt-6 flex flex-col gap-6 rounded-[2rem] border border-sand/80 bg-white/60 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="flex min-w-0 items-center gap-5">
          <span className="font-display grid size-20 shrink-0 place-items-center rounded-3xl bg-maroon text-2xl font-semibold text-ivory">
            {initialsOf(organizer.name)}
          </span>
          <div className="min-w-0">
            <Eyebrow>Organizer</Eyebrow>
            <h1 className="font-display mt-1 text-4xl text-ink sm:text-5xl">{organizer.name}</h1>
            {organizer.website && (
              <a
                href={organizer.website}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-maroon hover:underline"
              >
                {organizer.website.replace(/^https?:\/\//, "").replace(/\/$/, "")} <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
        </div>
        {viewer?.id !== organizer.id && (
          <FollowButton organizerId={organizer.id} initialFollowing={follows.includes(organizer.id)} signedIn={!!viewer} returnTo={`/organizers/${slug}`} />
        )}
      </div>
      {organizer.bio && <p className="mt-6 max-w-3xl text-lg leading-relaxed whitespace-pre-line text-ink-soft">{organizer.bio}</p>}

      <h2 className="font-display mt-12 text-3xl text-ink">Upcoming events</h2>
      <div className="mt-6">
        {events.length === 0 ? (
          <EmptyState
            icon={<CalendarHeart className="size-7" strokeWidth={1.6} />}
            title="Nothing scheduled right now"
            description="Follow this organizer to see their next event on your profile as soon as it's listed."
          />
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-6">
            {events.map((e) => (
              <EventCard key={e.id} event={e} category={cats[e.category_id]} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
