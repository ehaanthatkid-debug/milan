import { photos } from "@/data/images";
import type { AgeGroup, Category, EventRecord, Tradition } from "@/lib/supabase/types";

/** The columns pages need to show an event (everything but the review bookkeeping). */
export const EVENT_COLUMNS =
  "id, slug, organizer_id, organizer_name, title, summary, description, category_id, tradition_id, age_group, age_note, event_date, start_time, end_time, venue_name, address, city, lat, lng, price, ticket_url, source_url, checked_on, image_path, image_url, status, review_note, is_sample, ticketing, created_at" as const;

export type EventListing = Pick<
  EventRecord,
  | "id"
  | "slug"
  | "organizer_id"
  | "organizer_name"
  | "title"
  | "summary"
  | "description"
  | "category_id"
  | "tradition_id"
  | "age_group"
  | "age_note"
  | "event_date"
  | "start_time"
  | "end_time"
  | "venue_name"
  | "address"
  | "city"
  | "lat"
  | "lng"
  | "price"
  | "ticket_url"
  | "source_url"
  | "checked_on"
  | "image_path"
  | "image_url"
  | "status"
  | "review_note"
  | "is_sample"
  | "ticketing"
  | "created_at"
>;

export type RsvpCounts = Record<string, { going: number; interested: number }>;
export type CategoryMap = Record<string, Category>;
export type TraditionMap = Record<string, Tradition>;

/** Shown on every event Milan only lists (doesn't sell tickets for). */
export const LISTING_NOTICE = "Milan doesn't sell tickets for listed events. Confirm details with the organizer.";

export const AGE_GROUPS: AgeGroup[] = ["all", "kids", "adults"];
export const AGE_GROUP_LABELS: Record<AgeGroup, string> = {
  all: "For everyone",
  kids: "For kids",
  adults: "Adults only",
};

/** Cities suggested on the submit form and offered as filters. Organizers can type any other city. */
export const CITY_SUGGESTIONS = ["Seattle", "Bellevue", "Redmond", "Sammamish", "Kirkland", "Issaquah", "Bothell", "Renton", "Kent", "Lynnwood"];

/** Shown when an event has no photo. */
export const FALLBACK_IMAGE = photos.bokehLights;

export const EVENT_IMAGE_BUCKET = "event-images";

/** Public URL of an event's photo: an upload in Supabase Storage, or a seeded image URL. */
export function eventImage(e: Pick<EventRecord, "image_path" | "image_url">) {
  if (e.image_path) {
    return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${EVENT_IMAGE_BUCKET}/${e.image_path}`;
  }
  return e.image_url ?? FALLBACK_IMAGE;
}

/** "HH:MM:SS" from Postgres → "HH:MM". */
export function hhmm(time: string) {
  return time.slice(0, 5);
}

/** Today's date (YYYY-MM-DD) in Seattle, where every event happens — not the server's timezone. */
export function todayInSeattle(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isFree(e: Pick<EventRecord, "price">) {
  return Number(e.price) === 0;
}

export function sortByDate<T extends Pick<EventRecord, "event_date" | "start_time">>(list: T[]) {
  return [...list].sort((a, b) => a.event_date.localeCompare(b.event_date) || a.start_time.localeCompare(b.start_time));
}

export function categoryMap(categories: Category[]): CategoryMap {
  return Object.fromEntries(categories.map((c) => [c.id, c]));
}

export function traditionMap(traditions: Tradition[]): TraditionMap {
  return Object.fromEntries(traditions.map((t) => [t.id, t]));
}

/** "Ages 5–12" if the organizer gave one, otherwise the age group's label. */
export function ageLabel(e: Pick<EventRecord, "age_group" | "age_note">) {
  return e.age_note?.trim() || AGE_GROUP_LABELS[e.age_group];
}

/** YYYY-MM-DD plus a number of days, without timezone surprises. */
export function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** Friday–Sunday of this week (or the coming weekend, Monday–Thursday), as a date range. */
export function weekendRange(today: string) {
  const [y, m, d] = today.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (dow === 0) return { from: today, to: today };
  if (dow === 6) return { from: today, to: addDays(today, 1) };
  if (dow === 5) return { from: today, to: addDays(today, 2) };
  return { from: addDays(today, 5 - dow), to: addDays(today, 7 - dow) };
}

export function mapsUrl(e: Pick<EventRecord, "venue_name" | "address">) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${e.venue_name}, ${e.address}`)}`;
}

export function directionsUrl(e: Pick<EventRecord, "venue_name" | "address">) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${e.venue_name}, ${e.address}`)}`;
}
