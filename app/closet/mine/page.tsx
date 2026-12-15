import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Landmark, PencilLine, Plus, Shirt } from "lucide-react";
import { ClosetOrderCard } from "@/components/closet/ClosetOrderCard";
import { ButtonLink } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { EmptyState } from "@/components/ui/States";
import { CLOSET_COLUMNS, closetPhotos, type ClosetListing, type ClosetOrder } from "@/lib/closet";
import { payoutAccount } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { paymentsConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My closet", robots: { index: false } };

const LISTING_STATUS: Record<string, string> = { pending: "Waiting for review", approved: "Live", rejected: "Not approved", removed: "Removed" };

export default async function MyClosetPage({ searchParams }: PageProps<"/closet/mine">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/closet/mine");
  const saved = (await searchParams).saved;
  const supabase = await createClient();
  const [{ data: listingRows }, { data: orderRows }] = await Promise.all([
    supabase.from("closet_listings").select(CLOSET_COLUMNS).eq("owner_id", viewer.id).order("created_at", { ascending: false }),
    supabase.from("closet_orders").select("*").eq("seller_id", viewer.id).neq("status", "cancelled").order("created_at", { ascending: false }),
  ]);
  const listings = (listingRows ?? []) as ClosetListing[];
  const orders = ((orderRows ?? []) as ClosetOrder[]).filter((o) => o.status !== "requested");
  const slugOf = Object.fromEntries(listings.map((l) => [l.id, l.slug]));
  const paymentsOn = paymentsConfigured();
  const ready = paymentsOn ? !!(await payoutAccount(viewer.id))?.charges_enabled : false;

  return (
    <section className="mx-auto max-w-[1100px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-12">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Eyebrow>Festive Closet</Eyebrow>
          <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">My closet</h1>
        </div>
        <ButtonLink href="/closet/new" size="lg">
          <Plus className="size-4" /> List an outfit
        </ButtonLink>
      </div>
      {saved && (
        <p className="mt-6 flex items-center gap-2 rounded-2xl border border-leaf/30 bg-leaf-soft px-4 py-3 text-sm text-leaf">
          <CheckCircle2 className="size-4" /> Sent for review.
        </p>
      )}
      {listings.length > 0 && paymentsOn && !ready && (
        <p className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-gold/40 bg-saffron-soft px-4 py-3 text-sm text-maroon-ink">
          <Landmark className="size-4" /> People can&apos;t rent or buy your outfits until you set up payouts.
          <Link href="/payouts" className="font-semibold underline">
            Set up payouts
          </Link>
        </p>
      )}

      <h2 className="font-display mt-10 text-2xl text-ink">Orders</h2>
      <div className="mt-3 space-y-3">
        {orders.length === 0 ? (
          <p className="text-ink-soft">Rentals and purchases of your outfits show up here, with the next step to take.</p>
        ) : (
          orders.map((o) => <ClosetOrderCard key={o.id} order={o} side="seller" slug={slugOf[o.listing_id]} />)
        )}
      </div>

      <h2 className="font-display mt-12 text-2xl text-ink">Your listings</h2>
      <div className="mt-3 space-y-3">
        {listings.length === 0 ? (
          <EmptyState icon={<Shirt className="size-7" strokeWidth={1.6} />} title="Nothing listed yet" description="List an outfit to rent or sell. It goes live after an admin approves it." action={<ButtonLink href="/closet/new">List an outfit</ButtonLink>} />
        ) : (
          listings.map((l) => (
            <div key={l.id} className="flex items-center gap-4 rounded-3xl border border-sand/80 bg-white/70 p-3">
              <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-ivory-200">
                {closetPhotos(l)[0] && <Image src={closetPhotos(l)[0]} alt="" fill sizes="64px" className="object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display truncate text-lg text-ink">{l.title}</p>
                <p className="text-sm text-ink-soft">
                  {LISTING_STATUS[l.status]}
                  {l.sold ? " · Sold" : ""}
                  {l.review_note ? ` · ${l.review_note}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Link href={`/closet/${l.slug}`} className="inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-ink/5">
                  View
                </Link>
                {l.status !== "removed" && (
                  <Link href={`/closet/listings/${l.id}/edit`} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-ink/5">
                    <PencilLine className="size-4" /> Edit
                  </Link>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
