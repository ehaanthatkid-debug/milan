import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ClosetListingForm } from "@/components/closet/ClosetListingForm";
import { BackLink } from "@/components/detail/DetailBits";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { CLOSET_COLUMNS, type ClosetListing } from "@/lib/closet";
import { getViewer } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit outfit", robots: { index: false } };

export default async function EditOutfitPage({ params }: PageProps<"/closet/listings/[id]/edit">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/sign-in?next=/closet/listings/${id}/edit`);
  const supabase = await createClient();
  const { data } = await supabase.from("closet_listings").select(CLOSET_COLUMNS).eq("id", id).maybeSingle();
  const listing = data as ClosetListing | null;
  if (!listing || listing.owner_id !== viewer.id) notFound();
  return (
    <section className="mx-auto max-w-3xl px-4 pt-4 sm:px-6 lg:pt-8">
      <BackLink href="/closet/mine">My closet</BackLink>
      <Eyebrow className="mt-6">Edit outfit</Eyebrow>
      <h1 className="font-display mt-3 text-[2.4rem] leading-[1.02] text-ink sm:text-5xl">{listing.title}</h1>
      <div className="mt-8">
        <ClosetListingForm userId={viewer.id} listing={listing} />
      </div>
    </section>
  );
}
