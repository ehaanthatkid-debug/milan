import { Hero } from "@/components/home/Hero";
import { ThisWeek } from "@/components/home/ThisWeek";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { OrganizerBand } from "@/components/home/OrganizerBand";
import { todayInSeattle } from "@/lib/events";
import { getApprovedEvents, getCategories, getRsvpCounts } from "@/lib/queries";

export default async function HomePage() {
  const today = todayInSeattle();
  const [events, categories] = await Promise.all([getApprovedEvents({ from: today, limit: 8 }), getCategories()]);
  const counts = await getRsvpCounts(events.map((e) => e.id));
  // Prefer a real event for the hero card; fall back to a sample one.
  const spotlight = events.find((e) => !e.is_sample) ?? events[0];

  return (
    <>
      <Hero spotlight={spotlight} />
      <ThisWeek events={events} categories={categories} counts={counts} today={today} />
      <CategoryGrid categories={categories} />
      <OrganizerBand />
    </>
  );
}
