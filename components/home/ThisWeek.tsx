import { ArrowRight, CalendarPlus } from "lucide-react";
import type { Category } from "@/lib/supabase/types";
import { categoryMap, type EventListing, type RsvpCounts } from "@/lib/events";
import { EventCard } from "@/components/cards/EventCard";
import { ButtonLink } from "@/components/ui/Button";
import { Rail } from "@/components/ui/Rail";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { EmptyState } from "@/components/ui/States";
import { daysBetween, parseLocalDate } from "@/lib/utils";

/** The next upcoming events, soonest first. */
export function ThisWeek({
  events,
  categories,
  counts,
  today,
}: {
  events: EventListing[];
  categories: Category[];
  counts: RsvpCounts;
  today: string;
}) {
  const cats = categoryMap(categories);
  const thisWeek = events.filter((e) => daysBetween(parseLocalDate(today), parseLocalDate(e.event_date)) <= 7).length;
  const isThisWeek = thisWeek >= 2;

  return (
    <section className="mx-auto max-w-[1400px] px-4 pt-20 sm:px-6 lg:px-8 lg:pt-28">
      <Reveal>
        <SectionHeading
          eyebrow={isThisWeek ? `${thisWeek} events in the next 7 days` : "On the calendar"}
          title={
            isThisWeek ? (
              <>
                Happening <em>this week</em>
              </>
            ) : (
              <>
                Coming up <em>next</em>
              </>
            )
          }
          action={
            <ButtonLink href="/events" variant="outline" size="sm" className="md:mr-28">
              All events <ArrowRight className="size-4" />
            </ButtonLink>
          }
        />
      </Reveal>
      <Reveal delay={0.1} className="mt-10">
        {events.length === 0 ? (
          <EmptyState
            icon={<CalendarPlus className="size-7" strokeWidth={1.6} />}
            title="No upcoming events yet"
            description="Organizers are adding their events. Hosting something? List it free."
            action={<ButtonLink href="/organizer">List an event</ButtonLink>}
          />
        ) : (
          <Rail label="Upcoming events" itemClassName="w-[82vw] sm:w-[360px] lg:w-[380px]">
            {events.map((e) => (
              <EventCard key={e.id} event={e} category={cats[e.category_id]} going={counts[e.id]?.going} />
            ))}
          </Rail>
        )}
      </Reveal>
    </section>
  );
}
