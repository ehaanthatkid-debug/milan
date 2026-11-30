import Image from "next/image";
import Link from "next/link";
import { MapPin } from "lucide-react";
import type { AgeGroup, Category } from "@/lib/supabase/types";
import { eventImage, hhmm, isFree, type EventListing } from "@/lib/events";
import { cn, dayOfMonth, formatCount, formatPrice, formatShortDate, formatTime, monthShort, weekdayShort } from "@/lib/utils";

export function DateBadge({ date, className }: { date: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex w-14 flex-col items-center rounded-2xl bg-ivory/95 py-1.5 text-center shadow-sm backdrop-blur",
        className,
      )}
    >
      <span className="text-[0.62rem] font-semibold tracking-[0.18em] text-maroon uppercase">{monthShort(date)}</span>
      <span className="font-display text-2xl leading-none font-semibold text-ink">{dayOfMonth(date)}</span>
      <span className="text-[0.62rem] font-medium tracking-wider text-ink-mute uppercase">{weekdayShort(date)}</span>
    </div>
  );
}

const AGE_BADGE: Record<AgeGroup, string> = { all: "All ages", kids: "Kids", adults: "Adults" };

export function AgeBadge({ group, className }: { group: AgeGroup; className?: string }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-[0.7rem] font-semibold tracking-wide backdrop-blur-md",
        group === "kids" && "bg-saffron text-maroon-ink",
        group === "adults" && "bg-maroon-ink/75 text-ivory",
        group === "all" && "bg-ivory/90 text-ink",
        className,
      )}
    >
      {AGE_BADGE[group]}
    </span>
  );
}

/** Marks seed data so nobody mistakes it for a real event. */
export function SampleBadge({ className }: { className?: string }) {
  return (
    <span
      title="Sample listing to show how Milan works. Not a real event."
      className={cn(
        "rounded-full bg-ink px-2.5 py-1 text-[0.7rem] font-semibold tracking-[0.08em] text-ivory uppercase",
        className,
      )}
    >
      Sample
    </span>
  );
}

export function PriceLabel({ event, className }: { event: Pick<EventListing, "price">; className?: string }) {
  if (isFree(event)) {
    return <span className={cn("font-semibold text-leaf", className)}>Free</span>;
  }
  return (
    <span className={cn("text-ink-soft", className)}>
      From <span className="font-semibold text-ink">{formatPrice(Number(event.price))}</span>
    </span>
  );
}

export function GoingCount({ going, className }: { going?: number; className?: string }) {
  if (!going) return null;
  return <span className={cn("text-sm text-ink-mute", className)}>{formatCount(going)} going</span>;
}

export function EventCard({
  event,
  category,
  going,
  className,
  sizes = "(min-width: 1024px) 380px, 80vw",
}: {
  event: EventListing;
  category?: Category;
  going?: number;
  className?: string;
  sizes?: string;
}) {
  return (
    <Link href={`/events/${event.slug}`} className={cn("group block", className)}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-ivory-200 shadow-card transition-shadow duration-500 group-hover:shadow-lift">
        <Image
          src={eventImage(event)}
          alt={event.title}
          fill
          sizes={sizes}
          className="object-cover transition-transform duration-700 ease-[var(--ease-soft)] group-hover:scale-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-maroon-ink/55 via-transparent to-transparent" />
        <DateBadge date={event.event_date} className="absolute top-3 left-3" />
        {event.is_sample && <SampleBadge className="absolute top-3 right-3" />}
        {category && (
          <span className="absolute bottom-3 left-3 rounded-full bg-maroon-ink/45 px-3 py-1 text-xs font-medium tracking-wide text-ivory backdrop-blur-md">
            {category.name}
          </span>
        )}
        <AgeBadge group={event.age_group} className="absolute right-3 bottom-3" />
      </div>
      <div className="px-1 pt-4">
        <p className="text-xs font-semibold tracking-[0.12em] text-gold-deep uppercase">
          {formatShortDate(event.event_date)} · {formatTime(hhmm(event.start_time))}
        </p>
        <h3 className="font-display mt-1.5 line-clamp-2 text-[1.3rem] leading-snug text-ink transition-colors group-hover:text-maroon">
          {event.title}
        </h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink-soft">
          <MapPin className="size-3.5 shrink-0 text-ink-mute" />
          <span className="truncate">
            {event.venue_name} · {event.city}
          </span>
        </p>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-sand/80 pt-3 text-sm">
          <PriceLabel event={event} />
          <GoingCount going={going} />
        </div>
      </div>
    </Link>
  );
}
