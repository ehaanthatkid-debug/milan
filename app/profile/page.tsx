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
import { getCategories, getMyFollows, getMyRsvps, getViewer } from "@/lib/queries";
import Link from "next/link";
import { CustomerBookingCard, type Contacts } from "@/components/vendors/BookingCards";
import type { Booking } from "@/lib/vendors";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your profile", robots: { index: false } };

const ROLE_COPY = {
  customer: "Member",
  organizer: "Organizer",
  vendor: "Vendor",
  admin: "Admin",
} as const;

export default async function ProfilePage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/profile");

  const [myRsvps, categories, followIds] = await Promise.all([getMyRsvps(viewer), getCategories(), getMyFollows(viewer)]);
  const ids = Object.keys(myRsvps);
  const supabase = await createClient();
  let events: EventListing[] = [];
  if (ids.length) {
    const { data } = await supabase.from("events").select(EVENT_COLUMNS).in("id", ids).gte("event_date", todayInSeattle());
    events = sortByDate((data ?? []) as EventListing[]);
  }
  let followed: { id: string; name: string; slug: string }[] = [];
  let fromFollowed: EventListing[] = [];
  if (followIds.length) {
    const [orgs, evs] = await Promise.all([
      supabase.from("organizers").select("id, name, slug").in("id", followIds).order("name"),
      supabase
        .from("events")
        .select(EVENT_COLUMNS)
        .in("organizer_id", followIds)
        .eq("status", "approved")
        .gte("event_date", todayInSeattle())
        .order("event_date")
        .limit(6),
    ]);
    followed = orgs.data ?? [];
    fromFollowed = (evs.data ?? []) as EventListing[];
  }
  const cats = categoryMap(categories);
  const going = events.filter((e) => myRsvps[e.id] === "going");

  // Bookings you've requested from vendors
  const [{ data: bookingRows }, { data: myReviews }] = await Promise.all([
    supabase.from("bookings").select("*").eq("customer_id", viewer.id).order("event_date", { ascending: false }),
    supabase.from("reviews").select("booking_id").eq("author_id", viewer.id),
  ]);
  const bookings = (bookingRows ?? []) as Booking[];
  const reviewed = new Set((myReviews ?? []).map((r) => r.booking_id));
  const vendorIds = Array.from(new Set(bookings.map((b) => b.vendor_id)));
  const { data: vendorRows } = vendorIds.length
    ? await supabase.from("vendors").select("id, slug, business_name").in("id", vendorIds)
    : { data: [] as { id: string; slug: string; business_name: string }[] };
  const vendorById = Object.fromEntries((vendorRows ?? []).map((v) => [v.id, v]));
  const contacts: Record<string, Contacts> = {};
  await Promise.all(
    bookings.map(async (b) => {
      if (!["accepted", "paid", "completed"].includes(b.status)) {
        const v = vendorById[b.vendor_id];
        contacts[b.id] = v ? { customer_name: "", customer_email: "", vendor_name: v.business_name, vendor_email: "" } : null;
        return;
      }
      const { data } = await supabase.rpc("booking_contacts", { target_booking: b.id });
      contacts[b.id] = data?.[0] ?? null;
    }),
  );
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
        <div className="rounded-[1.75rem] border border-sand/80 bg-white/70 p-5 sm:p-6">
          <p className="font-display text-2xl text-ink">{viewer.role === "vendor" ? "Your vendor business" : "Run a vendor business?"}</p>
          <p className="mt-1 text-sm text-ink-soft">
            {viewer.role === "vendor" ? "Answer booking requests and update your prices and dates." : "Caterers, DJs, mehndi artists, photographers and more can apply to be listed."}
          </p>
          <ButtonLink href="/vendor" variant="outline" size="sm" className="mt-4">
            {viewer.role === "vendor" ? "Vendor dashboard" : "Apply as a vendor"}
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

      <h2 id="bookings" className="font-display mt-12 scroll-mt-28 text-3xl text-ink">Your bookings</h2>
      {bookings.length === 0 ? (
        <p className="mt-3 text-ink-soft">
          Booking requests you send to vendors show up here.{" "}
          <Link href="/vendors" className="font-medium text-maroon hover:underline">
            Find a vendor
          </Link>
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {bookings.map((b) => (
            <CustomerBookingCard
              key={b.id}
              booking={b}
              vendorSlug={vendorById[b.vendor_id]?.slug ?? null}
              contacts={contacts[b.id] ?? null}
              reviewed={reviewed.has(b.id)}
            />
          ))}
        </div>
      )}

      <h2 className="font-display mt-12 text-3xl text-ink">Following</h2>
      {followed.length === 0 ? (
        <p className="mt-3 text-ink-soft">Follow organizers from their events to see what they list next.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {followed.map((o) => (
              <Link key={o.id} href={`/organizers/${o.slug}`} className="rounded-full border border-sand bg-white/70 px-4 py-2 text-sm font-medium text-ink hover:border-maroon/30 hover:text-maroon">
                {o.name}
              </Link>
            ))}
          </div>
          {fromFollowed.length > 0 && (
            <div className="mt-4 space-y-3">
              {fromFollowed.map((e) => (
                <EventRow key={e.id} event={e} category={cats[e.category_id]} />
              ))}
            </div>
          )}
        </>
      )}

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
