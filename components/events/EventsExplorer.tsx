"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, CalendarRange, CircleDollarSign, LayoutGrid, List, MapPin, Search, Users, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { AgeGroup, Category, RsvpStatus } from "@/lib/supabase/types";
import { AGE_GROUPS, AGE_GROUP_LABELS, categoryMap, isFree, sortByDate, type EventListing, type RsvpCounts } from "@/lib/events";
import { EventCard } from "@/components/cards/EventCard";
import { EventRow } from "./EventRow";
import { EventsCalendar } from "@/components/calendar/EventsCalendar";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FilterChip, SegmentedControl, SelectPill } from "@/components/ui/Filters";
import { EmptyState } from "@/components/ui/States";
import { useToday } from "@/lib/use-today";
import { daysBetween, parseLocalDate } from "@/lib/utils";

type View = "grid" | "list" | "calendar";
type DateFilter = "any" | "week" | "weekend" | "month" | "later" | "on";
type PriceFilter = "any" | "free" | "under25" | "25to75" | "over75";
type AgeFilter = "any" | AgeGroup;

const DATE_OPTIONS: { value: DateFilter; label: string }[] = [
  { value: "any", label: "Any date" },
  { value: "week", label: "Next 7 days" },
  { value: "weekend", label: "This weekend" },
  { value: "month", label: "Next 30 days" },
  { value: "later", label: "More than 30 days out" },
  { value: "on", label: "On a specific date" },
];

const PRICE_OPTIONS: { value: PriceFilter; label: string }[] = [
  { value: "any", label: "Any price" },
  { value: "free", label: "Free" },
  { value: "under25", label: "Under $25" },
  { value: "25to75", label: "$25 – $75" },
  { value: "over75", label: "Over $75" },
];

const AGE_OPTIONS: { value: AgeFilter; label: string }[] = [
  { value: "any", label: "Any age" },
  ...AGE_GROUPS.map((g) => ({ value: g, label: AGE_GROUP_LABELS[g] })),
];

function matchesDate(e: EventListing, filter: DateFilter, today: string, on: string) {
  if (filter === "on") return !on || e.event_date === on;
  const now = parseLocalDate(today);
  const diff = daysBetween(now, parseLocalDate(e.event_date));
  switch (filter) {
    case "any":
      return true;
    case "week":
      return diff <= 7;
    case "month":
      return diff <= 30;
    case "later":
      return diff > 30;
    case "weekend": {
      // Friday through Sunday of the current week (or the coming one, Monday–Thursday).
      const dow = now.getDay();
      const start = dow === 0 || dow >= 5 ? 0 : 5 - dow;
      const end = dow === 0 ? 0 : start + (7 - Math.max(dow, 5));
      return diff >= start && diff <= end;
    }
  }
}

function matchesPrice(e: EventListing, filter: PriceFilter) {
  const p = Number(e.price);
  switch (filter) {
    case "any":
      return true;
    case "free":
      return isFree(e);
    case "under25":
      return p > 0 && p < 25;
    case "25to75":
      return p >= 25 && p <= 75;
    case "over75":
      return p > 75;
  }
}

/** Accepts a category id ("garba") or name ("Garba") from links. */
function findCategory(categories: Category[], value?: string) {
  if (!value) return undefined;
  const v = value.toLowerCase();
  return categories.find((c) => c.id === v || c.name.toLowerCase() === v)?.id;
}

export function EventsExplorer({
  events,
  categories,
  counts,
  myRsvps,
  serverToday,
  initial,
}: {
  events: EventListing[];
  categories: Category[];
  counts: RsvpCounts;
  myRsvps: Record<string, RsvpStatus>;
  serverToday: string;
  initial: { q?: string; category?: string; city?: string; age?: string };
}) {
  const today = useToday(serverToday);
  const cats = useMemo(() => categoryMap(categories), [categories]);
  const cities = useMemo(() => Array.from(new Set(events.map((e) => e.city))).sort(), [events]);

  const [q, setQ] = useState(initial.q ?? "");
  const [category, setCategory] = useState<string>(
    initial.category === "free" || initial.category === "Free" ? "free" : (findCategory(categories, initial.category) ?? "all"),
  );
  const [city, setCity] = useState(cities.find((c) => c.toLowerCase() === initial.city?.toLowerCase()) ?? "");
  const [date, setDate] = useState<DateFilter>("any");
  const [onDate, setOnDate] = useState("");
  const [price, setPrice] = useState<PriceFilter>("any");
  const [age, setAge] = useState<AgeFilter>(AGE_GROUPS.includes(initial.age as AgeGroup) ? (initial.age as AgeGroup) : "any");
  const [view, setView] = useState<View>("grid");

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sortByDate(events).filter((e) => {
      if (e.event_date < today) return false;
      if (category === "free" ? !isFree(e) : category !== "all" && e.category_id !== category) return false;
      if (city && e.city !== city) return false;
      if (age !== "any" && e.age_group !== age) return false;
      if (!matchesDate(e, date, today, onDate) || !matchesPrice(e, price)) return false;
      if (needle) {
        const hay = [e.title, e.summary, cats[e.category_id]?.name, e.city, e.venue_name, e.organizer_name]
          .join(" ")
          .toLowerCase();
        return needle.split(/\s+/).every((w) => hay.includes(w));
      }
      return true;
    });
  }, [events, q, category, city, date, onDate, price, age, today, cats]);

  const hasFilters =
    q.trim() !== "" || category !== "all" || city !== "" || date !== "any" || price !== "any" || age !== "any";

  function clearAll() {
    setQ("");
    setCategory("all");
    setCity("");
    setDate("any");
    setOnDate("");
    setPrice("any");
    setAge("any");
  }

  const chips = [{ id: "all", name: "All" }, ...categories, { id: "free", name: "Free" }];

  return (
    <>
      <div className="sticky top-16 z-30 mt-8 border-y border-sand/70 bg-ivory/90 backdrop-blur-xl lg:top-20">
        <div className="mx-auto max-w-[1400px] px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative flex h-11 flex-1 items-center rounded-full border border-sand bg-white/70 pr-2 pl-4 transition-colors focus-within:border-maroon/40 focus-within:bg-white lg:max-w-xs">
              <Search className="size-4 shrink-0 text-ink-mute" />
              <span className="sr-only">Search events</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search events, venues, organizers"
                className="w-full bg-transparent px-3 text-[0.95rem] text-ink placeholder:text-ink-mute focus:outline-none"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  aria-label="Clear search"
                  className="grid size-7 place-items-center rounded-full text-ink-mute hover:bg-ink/5"
                >
                  <X className="size-4" />
                </button>
              )}
            </label>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-1 lg:px-0">
              {chips.map((c) => (
                <FilterChip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)} layoutGroup="event-cat">
                  {c.name}
                </FilterChip>
              ))}
            </div>
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <SelectPill
              label="Date"
              value={date}
              onChange={(v) => setDate(v as DateFilter)}
              options={DATE_OPTIONS}
              icon={<CalendarDays className="pointer-events-none size-4" />}
            />
            {date === "on" && (
              <label className="inline-flex h-10 shrink-0 items-center rounded-full border border-maroon/40 bg-white px-3 text-sm text-ink">
                <span className="sr-only">Event date</span>
                <input type="date" value={onDate} min={today} onChange={(e) => setOnDate(e.target.value)} className="bg-transparent focus:outline-none" />
              </label>
            )}
            <SelectPill
              label="Price"
              value={price}
              onChange={(v) => setPrice(v as PriceFilter)}
              options={PRICE_OPTIONS}
              icon={<CircleDollarSign className="pointer-events-none size-4" />}
            />
            <SelectPill
              label="Ages"
              value={age}
              onChange={(v) => setAge(v as AgeFilter)}
              options={AGE_OPTIONS}
              icon={<Users className="pointer-events-none size-4" />}
            />
            <SelectPill
              label="City"
              value={city}
              onChange={setCity}
              options={[{ value: "", label: "All cities" }, ...cities.map((c) => ({ value: c, label: c }))]}
              icon={<MapPin className="pointer-events-none size-4" />}
            />
            <AnimatePresence>
              {hasFilters && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  onClick={clearAll}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-maroon hover:bg-maroon-soft"
                >
                  <X className="size-4" /> Clear all
                </motion.button>
              )}
            </AnimatePresence>
            <div className="ml-auto hidden sm:block">
              <ViewToggle view={view} setView={setView} />
            </div>
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between gap-4">
          <p className="text-sm text-ink-soft" aria-live="polite">
            <span className="font-semibold text-ink">{results.length}</span> upcoming {results.length === 1 ? "event" : "events"}
            {city ? ` in ${city}` : " across Seattle & the Eastside"}
          </p>
          <div className="sm:hidden">
            <ViewToggle view={view} setView={setView} compact />
          </div>
        </div>

        {events.length === 0 ? (
          <EmptyState
            title="No events listed yet"
            description="Organizers are adding their events. Hosting something? List it free."
            action={<ButtonLink href="/organizer">List an event</ButtonLink>}
          />
        ) : results.length === 0 ? (
          <EmptyState
            title="No events match those filters"
            description="Try a different date or city, or clear your filters to see everything coming up."
            action={<Button onClick={clearAll}>Clear all filters</Button>}
          />
        ) : view === "calendar" ? (
          <EventsCalendar events={results} categories={categories} today={today} marks={myRsvps} />
        ) : view === "list" ? (
          <div className="space-y-3">
            {results.map((e, i) => (
              <motion.div
                key={e.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: Math.min(i * 0.04, 0.3) }}
              >
                <EventRow event={e} category={cats[e.category_id]} going={counts[e.id]?.going} />
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-6">
            {results.map((e, i) => (
              <motion.div
                key={e.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: Math.min(i * 0.05, 0.35), ease: [0.22, 1, 0.36, 1] }}
              >
                <EventCard
                  event={e}
                  category={cats[e.category_id]}
                  going={counts[e.id]?.going}
                  sizes="(min-width: 1024px) 440px, (min-width: 640px) 50vw, 100vw"
                />
              </motion.div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function ViewToggle({ view, setView, compact }: { view: View; setView: (v: View) => void; compact?: boolean }) {
  return (
    <SegmentedControl
      value={view}
      onChange={setView}
      layoutGroup={compact ? "event-view-m" : "event-view"}
      options={[
        { value: "grid", label: compact ? "" : "Grid", icon: <LayoutGrid className="size-4" /> },
        { value: "list", label: compact ? "" : "List", icon: <List className="size-4" /> },
        { value: "calendar", label: compact ? "" : "Calendar", icon: <CalendarRange className="size-4" /> },
      ]}
    />
  );
}
