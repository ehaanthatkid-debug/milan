import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { ClosetCheckout } from "@/components/closet/ClosetCheckout";
import { BackLink } from "@/components/detail/DetailBits";
import { todayInSeattle } from "@/lib/events";
import { payoutAccount } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { paymentsConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";
import { CLOSET_COLUMNS, CONDITION_LABEL, GARMENT_LABEL, closetPhotos, type ClosetListing } from "@/lib/closet";

async function load(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("closet_listings").select(CLOSET_COLUMNS).eq("slug", slug).maybeSingle();
  return data as ClosetListing | null;
}

export async function generateMetadata({ params }: PageProps<"/closet/[slug]">): Promise<Metadata> {
  const l = await load((await params).slug);
  return l ? { title: l.title, robots: l.status === "approved" ? undefined : { index: false } } : {};
}

export default async function OutfitPage({ params }: PageProps<"/closet/[slug]">) {
  const listing = await load((await params).slug);
  if (!listing) notFound();
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data: booked } = await supabase.rpc("closet_booked_ranges", { target_listing: listing.id });
  const ready = paymentsConfigured() ? !!(await payoutAccount(listing.owner_id))?.charges_enabled : false;
  const pics = closetPhotos(listing);
  const isOwner = viewer?.id === listing.owner_id;

  return (
    <article className="mx-auto max-w-[1300px] px-4 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      <BackLink href="/closet">Festive Closet</BackLink>
      {listing.status !== "approved" && (
        <p className="mt-5 rounded-2xl border border-gold/40 bg-saffron-soft px-4 py-3 text-sm text-maroon-ink">
          <strong>Not public yet.</strong> Only you and Milan admins can see this listing until it&apos;s approved.
        </p>
      )}
      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
        <div className="grid grid-cols-2 gap-3">
          {pics.map((src, i) => (
            <div key={src} className={`relative overflow-hidden rounded-[1.5rem] bg-ivory-200 ${i === 0 ? "col-span-2 aspect-[4/5]" : "aspect-[3/4]"}`}>
              <Image src={src} alt={i === 0 ? listing.title : ""} fill preload={i === 0} sizes="(min-width: 1024px) 600px, 100vw" className="object-cover" />
            </div>
          ))}
        </div>
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-xs font-semibold tracking-[0.16em] text-gold-deep uppercase">{GARMENT_LABEL[listing.garment_type]}</p>
          <h1 className="font-display mt-2 text-[2.2rem] leading-[1.05] text-ink sm:text-5xl">{listing.title}</h1>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <Fact label="Size" value={listing.size_label} />
            <Fact label="Condition" value={CONDITION_LABEL[listing.condition]} />
            {listing.color && <Fact label="Color" value={listing.color} />}
            <Fact label="Where" value={listing.city} icon />
          </dl>
          {listing.size_notes && <p className="mt-3 text-sm text-ink-soft">Fit: {listing.size_notes}</p>}
          {listing.description && <p className="mt-4 leading-relaxed whitespace-pre-line text-ink-soft">{listing.description}</p>}
          <div className="mt-6 rounded-[1.75rem] border border-sand/80 bg-white/80 p-5 shadow-card">
            {isOwner ? (
              <p className="text-sm text-ink-soft">
                This is your listing.{" "}
                <Link href="/closet/mine" className="font-medium text-maroon underline">
                  Manage it in My closet
                </Link>
                .
              </p>
            ) : listing.status !== "approved" ? (
              <p className="text-sm text-ink-soft">Renting and buying open once this listing is approved.</p>
            ) : (
              <ClosetCheckout listing={listing} booked={booked ?? []} today={todayInSeattle()} signedIn={!!viewer} ready={ready} />
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function Fact({ label, value, icon }: { label: string; value: string; icon?: boolean }) {
  return (
    <div className="rounded-2xl border border-sand/80 bg-white/60 px-4 py-3">
      <dt className="text-xs font-semibold tracking-wider text-ink-mute uppercase">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-1 font-medium text-ink">
        {icon && <MapPin className="size-3.5 text-ink-mute" />}
        {value}
      </dd>
    </div>
  );
}
