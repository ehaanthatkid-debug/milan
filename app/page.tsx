import { Hero } from "@/components/home/Hero";
import { ThisWeek } from "@/components/home/ThisWeek";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { MarketplaceBand } from "@/components/home/MarketplaceBand";
import { OrganizerBand } from "@/components/home/OrganizerBand";
import { CLOSET_COLUMNS, type ClosetListing } from "@/lib/closet";
import { todayInSeattle } from "@/lib/events";
import { getApprovedEvents, getApprovedVendors, getCategories, getRatings, getRsvpCounts, getServices } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const today = todayInSeattle();
  const supabase = await createClient();
  const [events, categories, vendors, { data: outfitRows }] = await Promise.all([
    getApprovedEvents({ from: today, limit: 8 }),
    getCategories(),
    getApprovedVendors(),
    supabase.from("closet_listings").select(CLOSET_COLUMNS).eq("status", "approved").eq("sold", false).order("created_at", { ascending: false }).limit(4),
  ]);
  const featuredVendors = vendors.slice(0, 3);
  const vendorIds = featuredVendors.map((v) => v.id);
  const [counts, services, ratings] = await Promise.all([getRsvpCounts(events.map((e) => e.id)), getServices(vendorIds), getRatings(vendorIds)]);
  // Prefer a real event for the hero card; fall back to a sample one.
  const spotlight = events.find((e) => !e.is_sample) ?? events[0];

  return (
    <>
      <Hero spotlight={spotlight} />
      <ThisWeek events={events} categories={categories} counts={counts} today={today} />
      <CategoryGrid categories={categories} />
      <MarketplaceBand vendors={featuredVendors} services={services} ratings={ratings} outfits={(outfitRows ?? []) as ClosetListing[]} />
      <OrganizerBand />
    </>
  );
}
