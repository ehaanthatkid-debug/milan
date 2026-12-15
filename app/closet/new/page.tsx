import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClosetListingForm } from "@/components/closet/ClosetListingForm";
import { BackLink } from "@/components/detail/DetailBits";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { getViewer } from "@/lib/queries";

export const metadata: Metadata = { title: "List an outfit", robots: { index: false } };

export default async function NewOutfitPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/closet/new");
  return (
    <section className="mx-auto max-w-3xl px-4 pt-4 sm:px-6 lg:pt-8">
      <BackLink href="/closet/mine">My closet</BackLink>
      <Eyebrow className="mt-6">Festive Closet</Eyebrow>
      <h1 className="font-display mt-3 text-[2.4rem] leading-[1.02] text-ink sm:text-5xl">List an outfit</h1>
      <p className="mt-3 text-ink-soft">Rent it out, sell it, or both. An admin reviews it before it&apos;s public.</p>
      <div className="mt-8">
        <ClosetListingForm userId={viewer.id} />
      </div>
    </section>
  );
}
