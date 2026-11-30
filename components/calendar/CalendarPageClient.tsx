"use client";

import { CalendarHeart, CalendarPlus } from "lucide-react";
import { useState } from "react";
import type { Category, RsvpStatus } from "@/lib/supabase/types";
import type { EventListing } from "@/lib/events";
import { downloadCalendarFile } from "@/lib/calendar";
import { useToday } from "@/lib/use-today";
import { ButtonLink } from "@/components/ui/Button";
import { FilterChip, SegmentedControl } from "@/components/ui/Filters";
import { EmptyState } from "@/components/ui/States";
import { EventsCalendar } from "./EventsCalendar";

type Scope = "all" | "mine";

export function CalendarPageClient({
  events,
  categories,
  myRsvps,
  signedIn,
  serverToday,
}: {
  events: EventListing[];
  categories: Category[];
  myRsvps: Record<string, RsvpStatus>;
  signedIn: boolean;
  serverToday: string;
}) {
  const today = useToday(serverToday);
  const [scope, setScope] = useState<Scope>("all");
  const [category, setCategory] = useState("all");

  const list = events.filter((e) => {
    if (category !== "all" && e.category_id !== category) return false;
    if (scope === "mine") return !!myRsvps[e.id];
    return true;
  });
  const going = events.filter((e) => myRsvps[e.id] === "going" && e.event_date >= today);

  return (
    <section className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedControl
          value={scope}
          onChange={setScope}
          layoutGroup="cal-scope"
          className="self-start"
          options={[
            { value: "all", label: "All events" },
            { value: "mine", label: "My events" },
          ]}
        />
        {going.length > 0 && (
          <button
            type="button"
            onClick={() => downloadCalendarFile(going, "my-milan-events.ics", window.location.origin)}
            className="inline-flex h-10 items-center gap-2 self-start rounded-full border border-sand bg-white/60 px-4 text-sm font-medium text-ink transition-colors hover:border-maroon/30 hover:text-maroon"
          >
            <CalendarPlus className="size-4" />
            {going.length === 1 ? "Add the event I'm going to to my calendar" : `Add my ${going.length} events to my calendar`}
          </button>
        )}
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {[{ id: "all", name: "All" }, ...categories].map((c) => (
          <FilterChip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)} layoutGroup="cal-cat">
            {c.name}
          </FilterChip>
        ))}
      </div>

      <div className="mt-6">
        {scope === "mine" && list.length === 0 ? (
          <EmptyState
            icon={<CalendarHeart className="size-7" strokeWidth={1.6} />}
            title={signedIn ? "Nothing on your calendar yet" : "Sign in to see your events"}
            description={
              signedIn
                ? "Mark Going or Interested on any event and it shows up here."
                : "Your Going and Interested events show up here once you sign in."
            }
            action={
              signedIn ? <ButtonLink href="/events">Find events</ButtonLink> : <ButtonLink href="/sign-in?next=/calendar">Sign in</ButtonLink>
            }
          />
        ) : (
          <EventsCalendar key={`${scope}-${category}`} events={list} categories={categories} today={today} marks={myRsvps} />
        )}
      </div>
    </section>
  );
}
