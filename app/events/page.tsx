import type { Metadata } from "next";
import { photos } from "@/data/images";
import { EventsExplorer } from "@/components/events/EventsExplorer";
import { PageIntro } from "@/components/ui/PageIntro";
import { todayInSeattle } from "@/lib/events";
import { getApprovedEvents, getCategories, getMyRsvps, getRsvpCounts, getTraditions, getViewer } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Events",
  description: "Eid, Navratri, Diwali, Vaisakhi, Holi, music, wedding, and campus events across Seattle and the Eastside.",
};

export default async function EventsPage({ searchParams }: PageProps<"/events">) {
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const today = todayInSeattle();
  const viewer = await getViewer();
  const [events, categories, traditions, myRsvps] = await Promise.all([
    getApprovedEvents({ from: today }),
    getCategories(),
    getTraditions(),
    getMyRsvps(viewer),
  ]);
  const counts = await getRsvpCounts(events.map((e) => e.id));

  return (
    <>
      <PageIntro
        eyebrow="Events"
        title={
          <>
            Find your next <em>celebration</em>
          </>
        }
        description="Eid festivals, garba nights, Diwali melas, Vaisakhi, qawwali, Holi, and kids' workshops: South Asian events from every tradition across Seattle and the Eastside, in one place."
        images={[photos.garbaTwirl, photos.lampsBazaar, photos.gatkaWheel]}
      />
      <EventsExplorer
        key={JSON.stringify(sp)}
        events={events}
        categories={categories}
        traditions={traditions}
        counts={counts}
        myRsvps={myRsvps}
        serverToday={today}
        initial={{
          q: param("q"),
          category: param("category"),
          tradition: param("tradition"),
          city: param("city"),
          age: param("age"),
          when: param("when"),
          price: param("price"),
        }}
      />
    </>
  );
}
