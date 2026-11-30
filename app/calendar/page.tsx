import type { Metadata } from "next";
import { photos } from "@/data/images";
import { CalendarPageClient } from "@/components/calendar/CalendarPageClient";
import { PageIntro } from "@/components/ui/PageIntro";
import { todayInSeattle } from "@/lib/events";
import { getApprovedEvents, getCategories, getMyRsvps, getViewer } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Calendar",
  description: "South Asian events in Seattle and the Eastside, month by month, plus the ones you're going to.",
};

export default async function CalendarPage() {
  const today = todayInSeattle();
  // Include the start of this month so the current month's grid isn't half empty.
  const monthStart = `${today.slice(0, 8)}01`;
  const viewer = await getViewer();
  const [events, categories, myRsvps] = await Promise.all([
    getApprovedEvents({ from: monthStart }),
    getCategories(),
    getMyRsvps(viewer),
  ]);

  return (
    <>
      <PageIntro
        eyebrow="Calendar"
        title={
          <>
            What&apos;s on, <em>month by month</em>
          </>
        }
        description="Every event on Milan in one calendar. Switch to My events to see what you're going to."
        images={[photos.diyasWarm, photos.eidKids, photos.holiCrowd]}
      />
      <CalendarPageClient events={events} categories={categories} myRsvps={myRsvps} signedIn={!!viewer} serverToday={today} />
    </>
  );
}
