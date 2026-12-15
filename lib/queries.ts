import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Category, Organizer, Profile, RsvpStatus, Tradition } from "@/lib/supabase/types";
import { EVENT_COLUMNS, todayInSeattle, type EventListing, type RsvpCounts } from "@/lib/events";
import { VENDOR_COLUMNS, type Ratings, type Vendor, type VendorService } from "@/lib/vendors";

export type Viewer = Pick<Profile, "id" | "email" | "display_name" | "city" | "avatar_url" | "organization_name" | "role">;

/** The signed-in visitor's profile, or null when signed out. Fetched once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, display_name, city, avatar_url, organization_name, role")
    .eq("id", userId)
    .maybeSingle();
  return profile;
});

export const getCategories = cache(async (): Promise<Category[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").select("*").order("sort_order");
  if (error) throw error;
  return data;
});

export const getTraditions = cache(async (): Promise<Tradition[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("traditions").select("*").order("sort_order");
  if (error) throw error;
  return data;
});

export const getOrganizerBySlug = cache(async (slug: string): Promise<Organizer | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("organizers").select("*").eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data;
});

export async function getOrganizer(id: string | null): Promise<Organizer | null> {
  if (!id) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("organizers").select("*").eq("id", id).maybeSingle();
  return data;
}

/** Ids of the organizers the visitor follows. */
export async function getMyFollows(viewer: Viewer | null): Promise<string[]> {
  if (!viewer) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("follows").select("organizer_id").eq("user_id", viewer.id);
  if (error) throw error;
  return data.map((r) => r.organizer_id);
}

/** Approved events from `from` (default: today in Seattle) onward, soonest first. */
export async function getApprovedEvents({ from = todayInSeattle(), limit = 500 }: { from?: string; limit?: number } = {}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("status", "approved")
    .gte("event_date", from)
    .order("event_date")
    .order("start_time")
    .limit(limit);
  if (error) throw error;
  return data as EventListing[];
}

/** One event by slug. Row-level security decides who can see it: anyone if approved, otherwise its organizer and admins. */
export const getEventBySlug = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("events").select(EVENT_COLUMNS).eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data as EventListing | null;
});

export async function getRsvpCounts(eventIds: string[]): Promise<RsvpCounts> {
  if (eventIds.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("event_rsvp_counts", { event_ids: eventIds });
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.event_id, { going: Number(r.going), interested: Number(r.interested) }]));
}

/** The visitor's own RSVPs, keyed by event id. */
export async function getMyRsvps(viewer: Viewer | null): Promise<Record<string, RsvpStatus>> {
  if (!viewer) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.from("rsvps").select("event_id, status").eq("user_id", viewer.id);
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.event_id, r.status]));
}

// ---------------------------------------------------------------------------
// Vendors
// ---------------------------------------------------------------------------

export const getVendorBySlug = cache(async (slug: string): Promise<Vendor | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vendors").select(VENDOR_COLUMNS).eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data;
});

/** The visitor's own vendor profile, if they've applied. */
export const getMyVendor = cache(async (viewer: Viewer | null): Promise<Vendor | null> => {
  if (!viewer) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("vendors").select(VENDOR_COLUMNS).eq("owner_id", viewer.id).maybeSingle();
  return data;
});

export async function getApprovedVendors(): Promise<Vendor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vendors").select(VENDOR_COLUMNS).eq("status", "approved").order("business_name").limit(500);
  if (error) throw error;
  return data;
}

export async function getServices(vendorIds: string[]): Promise<VendorService[]> {
  if (!vendorIds.length) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("vendor_services").select("*").in("vendor_id", vendorIds).order("sort_order").order("created_at");
  if (error) throw error;
  return data;
}

/** Days vendors marked unavailable, from today on. */
export async function getBlockedDates(vendorIds: string[]): Promise<{ vendor_id: string; day: string }[]> {
  if (!vendorIds.length) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("vendor_blocked_dates").select("vendor_id, day").in("vendor_id", vendorIds).gte("day", todayInSeattle());
  if (error) throw error;
  return data;
}

export async function getRatings(vendorIds: string[]): Promise<Ratings> {
  if (!vendorIds.length) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("vendor_ratings", { vendor_ids: vendorIds });
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.vendor_id, { average: Number(r.average), total: Number(r.total) }]));
}
