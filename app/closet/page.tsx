import type { Metadata } from "next";
import { photos } from "@/data/images";
import { ClosetExplorer } from "@/components/closet/ClosetExplorer";
import { ButtonLink } from "@/components/ui/Button";
import { PageIntro } from "@/components/ui/PageIntro";
import { CLOSET_COLUMNS, type ClosetListing } from "@/lib/closet";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Festive Closet",
  description: "Rent or buy lehengas, sarees, sherwanis, and kids' festive wear from people in Seattle and the Eastside.",
};

export default async function ClosetPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("closet_listings").select(CLOSET_COLUMNS).eq("status", "approved").order("created_at", { ascending: false }).limit(500);
  return (
    <>
      <PageIntro
        eyebrow="Festive Closet"
        title={
          <>
            Wear it for the night, <em>not forever</em>
          </>
        }
        description="Rent or buy lehengas, sarees, sherwanis, and kids' outfits from people nearby. Every listing is reviewed, and deposits are a hold on your card, released when the outfit comes back."
        images={[photos.lehengaBridalRed, photos.lehengaMustard, photos.lehengaBlush]}
        aside={
          <ButtonLink href="/closet/new" variant="outline" size="sm" className="mt-6">
            List an outfit
          </ButtonLink>
        }
      />
      <ClosetExplorer listings={(data ?? []) as ClosetListing[]} />
    </>
  );
}
