import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarHeart, CalendarPlus, ShieldCheck } from "lucide-react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { EventRow } from "@/components/events/EventRow";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { ButtonLink } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { EmptyState } from "@/components/ui/States";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { EVENT_COLUMNS, categoryMap, sortByDate, todayInSeattle, type EventListing } from "@/lib/events";
import { getCategories, getMyRsvps, getViewer } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your profile", robots: { index: false } };

const ROLE_COPY = {
  customer: "Member",
  organizer: "Organizer",
  admin: "Admin",
} as const;

export default async function ProfilePage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/profile");

  const [myRsvps, categories] = await Promise.all([getMyRsvps(viewer), getCategories()]);
  const ids = Object.keys(myRsvps);
  let events: EventListing[] = [];
  if (ids.length) {
    const supabase = await createClient();
    const { data } = await supabase.from("events").select(EVENT_COLUMNS).in("id", ids).gte("event_date", todayInSeattle());
    events = sortByDate((data ?? []) as EventListing[]);
  }
  const cats = categoryMap(categories);
  const going = events.filter((e) => myRsvps[e.id] === "going");
  const interested = events.filter((e) => myRsvps[e.id] === "interested");

  return (
    <section className="mx-auto max-w-[1100px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-12">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <UserAvatar name={viewer.display_name || viewer.email || "?"} photo={viewer.avatar_url} size={72} />
          <div>
            <Eyebrow>{ROLE_COPY[viewer.role]}</Eyebrow>
            <h1 className="font-display mt-1 text-4xl text-ink sm:text-5xl">{viewer.display_name || "Your profile"}</h1>
            <p className="mt-1 text-sm text-ink-mute">{viewer.email}</p>
          </div>
        </div>
        <SignOutButton className="h-10 self-start rounded-full border border-sand px-4 text-sm font-medium text-ink hover:border-maroon/30 sm:self-center" />
      </div>

      <div className="mt-8 rounded-[1.75rem] border border-sand/80 bg-white/70 p-5 sm:p-6">
        <ProfileForm userId={viewer.id} name={viewer.display_name} city={viewer.city ?? ""} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-[1.75rem] border border-sand/80 bg-white/70 p-5 sm:p-6">
          <p className="font-display text-2xl text-ink">{viewer.role === "customer" ? "Hosting an event?" : "Your events"}</p>
          <p className="mt-1 text-sm text-ink-soft">
            {viewer.role === "customer"
              ? "Ask to become an organizer, then submit events for review."
              : "Submit events and see whether they've been approved."}
          </p>
          <ButtonLink href="/organizer" variant="outline" size="sm" className="mt-4">
            <CalendarPlus className="size-4" /> {viewer.role === "customer" ? "Become an organizer" : "Organizer dashboard"}
          </ButtonLink>
        </div>
        {viewer.role === "admin" && (
          <div className="rounded-[1.75rem] border border-sand/80 bg-white/70 p-5 sm:p-6">
            <p className="font-display text-2xl text-ink">Admin</p>
            <p className="mt-1 text-sm text-ink-soft">Review events and organizer requests, and manage roles.</p>
            <ButtonLink href="/admin" variant="outline" size="sm" className="mt-4">
              <ShieldCheck className="size-4" /> Open admin
            </ButtonLink>
          </div>
        )}
      </div>

      <h2 className="font-display mt-14 text-3xl text-ink">Going</h2>
      <div className="mt-4 space-y-3">
        {going.length === 0 ? (
          <EmptyState
            icon={<CalendarHeart className="size-7" strokeWidth={1.6} />}
            title="No upcoming events yet"
            description="Tap Going on any event and it shows up here and on your calendar."
            action={<ButtonLink href="/events">Find events</ButtonLink>}
          />
        ) : (
          going.map((e) => <EventRow key={e.id} event={e} category={cats[e.category_id]} />)
        )}
      </div>

      {interested.length > 0 && (
        <>
          <h2 className="font-display mt-12 text-3xl text-ink">Interested</h2>
          <div className="mt-4 space-y-3">
            {interested.map((e) => (
              <EventRow key={e.id} event={e} category={cats[e.category_id]} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
