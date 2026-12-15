import type { Metadata } from "next";
import { photos } from "@/data/images";
import { VendorsExplorer } from "@/components/vendors/VendorsExplorer";
import { ButtonLink } from "@/components/ui/Button";
import { PageIntro } from "@/components/ui/PageIntro";
import { todayInSeattle } from "@/lib/events";
import { getApprovedVendors, getBlockedDates, getRatings, getServices } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Vendors",
  description: "Caterers, DJs, dhol players, mehndi and makeup artists, decorators, photographers, planners, and boutiques in Seattle and the Eastside.",
};

export default async function VendorsPage({ searchParams }: PageProps<"/vendors">) {
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const vendors = await getApprovedVendors();
  const ids = vendors.map((v) => v.id);
  const [services, blocked, ratings] = await Promise.all([getServices(ids), getBlockedDates(ids), getRatings(ids)]);

  return (
    <>
      <PageIntro
        eyebrow="Vendors"
        title={
          <>
            The people behind <em>the celebration</em>
          </>
        }
        description="Caterers, DJs, dhol players, mehndi and makeup artists, decorators, photographers, planners, and boutiques. Prices and open dates up front; send a booking request in a minute."
        images={[photos.mehndiHands, photos.dholPlayer, photos.feastSpread]}
        aside={
          <ButtonLink href="/vendor" variant="outline" size="sm" className="mt-6">
            Run a business? Apply to be listed
          </ButtonLink>
        }
      />
      <VendorsExplorer
        key={JSON.stringify(sp)}
        vendors={vendors}
        services={services}
        blocked={blocked}
        ratings={ratings}
        today={todayInSeattle()}
        initial={{ q: param("q"), category: param("category"), area: param("area") }}
      />
    </>
  );
}
