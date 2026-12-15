"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarRange, CircleDollarSign, HandHeart, LayoutGrid, List, Map as MapIcon, MapPin, Search, Users, X, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import type { AgeGroup, Category, RsvpStatus, Tradition } from "@/lib/supabase/types";
import {
  AGE_GROUPS,
  AGE_GROUP_LABELS,
  addDays,
  categoryMap,
  isFree,
  sortByDate,
  traditionMap,
  weekendRange,
  type EventListing,
  type RsvpCounts,
} from "@/lib/events";
import { EventCard } from "@/components/cards/EventCard";
import { EventRow } from "./EventRow";
import { EventsCalendar } from "@/components/calendar/EventsCalendar";
import { MapView, type MapPin as Pin } from "@/components/map/Map";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FilterChip, SegmentedControl, SelectPill } from "@/components/ui/Filters";
import { EmptyState } from "@/components/ui/States";
import { useToday } from "@/lib/use-today";
import { cn, dayOfMonth, monthShort } from "@/lib/utils";

type View = "grid" | "list" | "map" | "calendar";
type PriceFilter = "any" | "free" | "under25" | "25to75" | "over75";
type AgeFilter = "any" | AgeGroup;
type Quick = "weekend" | "month" | null;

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

/** Accepts an id ("garba") or a name ("Garba") from links. */
function findId<T extends { id: string; name: string }>(list: T[], value?: string) {
  if (!value) return undefined;
  const v = value.toLowerCase();
  return list.find((c) => c.id === v || c.name.toLowerCase() === v)?.id;
}

const dateInput =
  "h-10 rounded-full border bg-white/50 px-3 text-sm text-ink focus:border-maroon/40 focus:outline-none [color-scheme:light]";

export function EventsExplorer({
  events,
  categories,
  traditions,
  counts,
  myRsvps,
  serverToday,
  initial,
}: {
  events: EventListing[];
  categories: Category[];
  traditions: Tradition[];
  counts: RsvpCounts;
  myRsvps: Record<string, RsvpStatus>;
  serverToday: string;
  initial: { q?: string; category?: string; tradition?: string; city?: string; age?: string; when?: string; price?: string };
}) {
  const today = useToday(serverToday);
  const cats = useMemo(() => categoryMap(categories), [categories]);
  const trads = useMemo(() => traditionMap(traditions), [traditions]);
  const cities = useMemo(() => Array.from(new Set(events.map((e) => e.city))).sort(), [events]);

  const startQuick: Quick = initial.when === "weekend" ? "weekend" : initial.when === "month" ? "month" : null;
  const startRange = startQuick === "weekend" ? weekendRange(serverToday) : startQuick === "month" ? { from: serverToday, to: addDays(serverToday, 30) } : { from: "", to: "" };

  const [q, setQ] = useState(initial.q ?? "");
  const [category, setCategory] = useState(findId(categories, initial.category) ?? "all");
  const [tradition, setTradition] = useState(findId(traditions, initial.tradition) ?? "");
  const [city, setCity] = useState(cities.find((c) => c.toLowerCase() === initial.city?.toLowerCase()) ?? "");
  const [from, setFrom] = useState(startRange.from);
  const [to, setTo] = useState(startRange.to);
  const [quick, setQuick] = useState<Quick>(startQuick);
  const [price, setPrice] = useState<PriceFilter>(initial.price === "free" || initial.category === "free" ? "free" : "any");
  const [age, setAge] = useState<AgeFilter>(AGE_GROUPS.includes(initial.age as AgeGroup) ? (initial.age as AgeGroup) : "any");
  const [view, setView] = useState<View>("grid");
  const [activeId, setActiveId] = useState<string | null>(null);

  function applyQuick(next: Quick) {
    if (next === quick || next === null) {
      setQuick(null);
      setFrom("");
      setTo("");
      return;
    }
    const range = next === "weekend" ? weekendRange(today) : { from: today, to: addDays(today, 30) };
    setQuick(next);
    setFrom(range.from);
    setTo(range.to);
  }

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sortByDate(events).filter((e) => {
      if (e.event_date < today) return false;
      if (category !== "all" && e.category_id !== category) return false;
      if (tradition && e.tradition_id !== tradition) return false;
      if (city && e.city !== city) return false;
      if (age !== "any" && e.age_group !== age) return false;
      if (from && e.event_date < from) return false;
      if (to && e.event_date > to) return false;
      if (!matchesPrice(e, price)) return false;
      if (needle) {
        const hay = [e.title, e.summary, cats[e.category_id]?.name, e.tradition_id ? trads[e.tradition_id]?.name : "", e.city, e.venue_name, e.organizer_name]
          .join(" ")
          .toLowerCase();
        return needle.split(/\s+/).every((w) => hay.includes(w));
      }
      return true;
    });
  }, [events, q, category, tradition, city, from, to, price, age, today, cats, trads]);

  const hasFilters =
    q.trim() !== "" || category !== "all" || tradition !== "" || city !== "" || from !== "" || to !== "" || price !== "any" || age !== "any";

  function clearAll() {
    setQ("");
    setCategory("all");
    setTradition("");
    setCity("");
    setFrom("");
    setTo("");
    setQuick(null);
    setPrice("any");
    setAge("any");
  }

  const pins: Pin[] = results
    .filter((e) => e.lat != null && e.lng != null)
    .map((e) => ({
      id: e.id,
      lat: Number(e.lat),
      lng: Number(e.lng),
      label: `${monthShort(e.event_date)} ${dayOfMonth(e.event_date)}`,
      title: e.title,
      subtitle: `${e.venue_name}, ${e.city}`,
      href: `/events/${e.slug}`,
    }));
  const unmapped = results.length - pins.length;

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
                <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="grid size-7 place-items-center rounded-full text-ink-mute hover:bg-ink/5">
                  <X className="size-4" />
                </button>
              )}
            </label>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-1 lg:px-0">
              {[{ id: "all", name: "All" }, ...categories].map((c) => (
                <FilterChip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)} layoutGroup="event-cat">
                  {c.name}
                </FilterChip>
              ))}
            </div>
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <span className="hidden shrink-0 items-center gap-1 text-xs font-semibold tracking-[0.14em] text-ink-mute uppercase sm:inline-flex">
              <Zap className="size-3.5" /> Quick
            </span>
            <QuickChip active={quick === "weekend"} onClick={() => applyQuick("weekend")}>
              This weekend
            </QuickChip>
            <QuickChip active={quick === "month"} onClick={() => applyQuick("month")}>
              Next 30 days
            </QuickChip>
            <QuickChip active={price === "free"} onClick={() => setPrice(price === "free" ? "any" : "free")}>
              Free events
            </QuickChip>
            <span className="mx-1 h-6 w-px shrink-0 bg-sand" aria-hidden="true" />
            <SelectPill
              label="Tradition"
              value={tradition}
              onChange={setTradition}
              options={[{ value: "", label: "Any tradition" }, ...traditions.map((t) => ({ value: t.id, label: t.name }))]}
              icon={<HandHeart className="pointer-events-none size-4" />}
            />
            <SelectPill
              label="City"
              value={city}
              onChange={setCity}
              options={[{ value: "", label: "All cities" }, ...cities.map((c) => ({ value: c, label: c }))]}
              icon={<MapPin className="pointer-events-none size-4" />}
            />
            <label className="flex shrink-0 items-center gap-1.5 text-sm text-ink-soft">
              <span className="sr-only sm:not-sr-only">From</span>
              <input
                type="date"
                aria-label="From date"
                value={from}
                min={today}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setQuick(null);
                }}
                className={cn(dateInput, from ? "border-maroon/40" : "border-sand")}
              />
            </label>
            <label className="flex shrink-0 items-center gap-1.5 text-sm text-ink-soft">
              <span className="sr-only sm:not-sr-only">to</span>
              <input
                type="date"
                aria-label="To date"
                value={to}
                min={from || today}
                onChange={(e) => {
                  setTo(e.target.value);
                  setQuick(null);
                }}
                className={cn(dateInput, to ? "border-maroon/40" : "border-sand")}
              />
            </label>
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
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between gap-4">
          <p className="text-sm text-ink-soft" aria-live="polite">
            <span className="font-semibold text-ink">{results.length}</span> upcoming {results.length === 1 ? "event" : "events"}
            {city ? ` in ${city}` : " across Seattle & the Eastside"}
          </p>
          <ViewToggle view={view} setView={setView} />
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
            description="Try different dates or a different city, or clear your filters to see everything coming up."
            action={<Button onClick={clearAll}>Clear all filters</Button>}
          />
        ) : view === "calendar" ? (
          <EventsCalendar events={results} categories={categories} today={today} marks={myRsvps} />
        ) : view === "map" ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
            <div className="order-2 space-y-3 lg:order-1 lg:max-h-[calc(100vh-16rem)] lg:overflow-y-auto lg:pr-2">
              {unmapped > 0 && (
                <p className="rounded-2xl bg-ivory-100 px-4 py-3 text-sm text-ink-soft ring-1 ring-sand/70">
                  {unmapped} {unmapped === 1 ? "event doesn't" : "events don't"} have a map pin yet, so {unmapped === 1 ? "it's" : "they're"} only in the list.
                </p>
              )}
              {results.map((e) => (
                <div key={e.id} onMouseEnter={() => setActiveId(e.id)} onMouseLeave={() => setActiveId(null)}>
                  <EventRow event={e} category={cats[e.category_id]} compact />
                </div>
              ))}
            </div>
            <div className="relative order-1 h-[55vh] overflow-hidden rounded-[1.75rem] shadow-card ring-1 ring-sand lg:sticky lg:top-60 lg:order-2 lg:h-[calc(100vh-16rem)]">
              <MapView pins={pins} activeId={activeId} zoom={13} />
            </div>
          </div>
        ) : view === "list" ? (
          <div className="space-y-3">
            {results.map((e, i) => (
              <motion.div key={e.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(i * 0.04, 0.3) }}>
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
                <EventCard event={e} category={cats[e.category_id]} going={counts[e.id]?.going} sizes="(min-width: 1024px) 440px, (min-width: 640px) 50vw, 100vw" />
              </motion.div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function QuickChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors active:scale-[0.97]",
        active ? "border-gold bg-saffron-soft text-maroon-ink" : "border-sand bg-white/50 text-ink-soft hover:border-gold/60 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function ViewToggle({ view, setView }: { view: View; setView: (v: View) => void }) {
  const options: { value: View; label: string; icon: React.ReactNode }[] = [
    { value: "grid", label: "Grid", icon: <LayoutGrid className="size-4" /> },
    { value: "list", label: "List", icon: <List className="size-4" /> },
    { value: "map", label: "Map", icon: <MapIcon className="size-4" /> },
    { value: "calendar", label: "Calendar", icon: <CalendarRange className="size-4" /> },
  ];
  return (
    <>
      <div className="sm:hidden">
        <SegmentedControl value={view} onChange={setView} layoutGroup="event-view-m" options={options.map((o) => ({ ...o, label: "" }))} />
      </div>
      <div className="hidden sm:block">
        <SegmentedControl value={view} onChange={setView} layoutGroup="event-view" options={options} />
      </div>
    </>
  );
}
