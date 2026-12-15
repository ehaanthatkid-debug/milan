import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, MapPin, Star } from "lucide-react";
import { CATEGORY_PHOTO, RatingLine } from "@/components/cards/VendorCard";
import { BackLink, ShareButton } from "@/components/detail/DetailBits";
import { AvailabilityCalendar } from "@/components/vendors/AvailabilityCalendar";
import { BookingRequestForm } from "@/components/vendors/BookingRequestForm";
import { Reveal } from "@/components/ui/Reveal";
import { todayInSeattle } from "@/lib/events";
import { SERVICE_FEE_RATE } from "@/lib/fees";
import { getBlockedDates, getRatings, getServices, getVendorBySlug, getViewer } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABEL, UNIT_LABEL, formatCents, vendorAreas, vendorPhotos } from "@/lib/vendors";
import { formatShortDate } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/vendors/[slug]">): Promise<Metadata> {
  const vendor = await getVendorBySlug((await params).slug);
  return vendor ? { title: vendor.business_name, description: vendor.tagline || undefined, robots: vendor.status === "approved" ? undefined : { index: false } } : {};
}

export default async function VendorPage({ params }: PageProps<"/vendors/[slug]">) {
  const { slug } = await params;
  const vendor = await getVendorBySlug(slug);
  if (!vendor) notFound();

  const viewer = await getViewer();
  const supabase = await createClient();
  const [services, blocked, ratings, { data: reviews }] = await Promise.all([
    getServices([vendor.id]),
    getBlockedDates([vendor.id]),
    getRatings([vendor.id]),
    supabase.from("reviews").select("id, author_name, rating, body, created_at").eq("vendor_id", vendor.id).eq("status", "approved").order("created_at", { ascending: false }).limit(50),
  ]);
  const today = todayInSeattle();
  const photos = vendorPhotos(vendor);
  const gallery = photos.length ? photos : [CATEGORY_PHOTO[vendor.category]];
  const isOwner = viewer?.id === vendor.owner_id;
  const live = vendor.status === "approved";

  return (
    <article className="mx-auto max-w-[1400px] px-4 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      <BackLink href="/vendors">All vendors</BackLink>
      {!live && (
        <p className="mt-5 rounded-2xl border border-gold/40 bg-saffron-soft px-4 py-3 text-sm text-maroon-ink">
          <strong>Not public yet.</strong> Only you and Milan admins can see this profile until it&apos;s approved.
        </p>
      )}

      <header className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-maroon px-3 py-1 text-xs font-semibold tracking-wide text-ivory">{CATEGORY_LABEL[vendor.category]}</span>
            <RatingLine rating={ratings[vendor.id]} />
          </div>
          <h1 className="font-display mt-4 text-[2.4rem] leading-[1.02] text-balance text-ink sm:text-5xl lg:text-[4rem]">{vendor.business_name}</h1>
          {vendor.tagline && <p className="mt-3 text-lg text-ink-soft sm:text-xl">{vendor.tagline}</p>}
          <p className="mt-3 flex items-center gap-1.5 text-sm text-ink-soft">
            <MapPin className="size-4 text-ink-mute" /> Based in {vendor.base_city}
            {vendor.service_areas.length > 0 && <> · serves {vendorAreas(vendor).filter((a) => a !== vendor.base_city).join(", ")}</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {vendor.instagram_url && (
            <a href={vendor.instagram_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="inline-flex h-10 items-center gap-2 rounded-full border border-sand bg-white/60 px-4 text-sm font-medium text-ink hover:border-maroon/30">
              Instagram <ExternalLink className="size-3.5" />
            </a>
          )}
          {vendor.website_url && (
            <a href={vendor.website_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="inline-flex h-10 items-center gap-2 rounded-full border border-sand bg-white/60 px-4 text-sm font-medium text-ink hover:border-maroon/30">
              Website <ExternalLink className="size-3.5" />
            </a>
          )}
          {live && <ShareButton title={vendor.business_name} />}
        </div>
      </header>

      <div className="no-scrollbar -mx-4 mt-7 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {gallery.map((src, i) => (
          <div key={src} className={`relative shrink-0 snap-start overflow-hidden rounded-[1.5rem] bg-ivory-200 ${gallery.length === 1 ? "aspect-[21/9] w-full" : "aspect-[4/3] w-[80vw] sm:w-[440px]"}`}>
            <Image src={src} alt={i === 0 ? vendor.business_name : ""} fill preload={i === 0} sizes="(min-width: 640px) 440px, 80vw" className="object-cover" />
          </div>
        ))}
      </div>
      {!photos.length && <p className="mt-2 text-xs text-ink-mute">Stock photo. This vendor hasn&apos;t added their own photos yet.</p>}

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-14">
        <div className="min-w-0">
          {vendor.description && (
            <section>
              <h2 className="font-display text-3xl text-ink">About</h2>
              <p className="mt-4 text-[1.05rem] leading-relaxed whitespace-pre-line text-ink-soft">{vendor.description}</p>
            </section>
          )}

          <section className="mt-12">
            <h2 className="font-display text-3xl text-ink">Services and prices</h2>
            {services.length === 0 ? (
              <p className="mt-3 text-ink-soft">No prices listed yet. Send a request and the vendor will quote.</p>
            ) : (
              <ul className="mt-4 divide-y divide-sand/70 overflow-hidden rounded-[1.5rem] border border-sand/80 bg-white/60">
                {services.map((s) => (
                  <li key={s.id} className="flex flex-col gap-1 p-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{s.name}</p>
                      {s.description && <p className="mt-1 text-sm text-ink-soft">{s.description}</p>}
                    </div>
                    <p className="shrink-0 text-ink">
                      <span className="font-display text-xl">{formatCents(s.price_cents)}</span> <span className="text-sm text-ink-mute">{UNIT_LABEL[s.unit]}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-12">
            <h2 className="font-display text-3xl text-ink">Availability</h2>
            <p className="mt-1 text-sm text-ink-soft">Days the vendor marked unavailable are crossed out. Everything else is open to request.</p>
            <div className="mt-4 max-w-md">
              <AvailabilityCalendar blocked={new Set(blocked.map((b) => b.day))} today={today} />
            </div>
          </section>

          <Reveal>
            <section className="mt-12">
              <h2 className="font-display text-3xl text-ink">Reviews</h2>
              <p className="mt-1 text-sm text-ink-soft">Only customers who completed a booking through Milan can leave a review.</p>
              {!reviews?.length ? (
                <p className="mt-4 rounded-2xl bg-ivory-100 p-5 text-ink-soft ring-1 ring-sand/70">No reviews yet.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {reviews.map((r) => (
                    <li key={r.id} className="rounded-2xl border border-sand/80 bg-white/60 p-5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-0.5" aria-label={`${r.rating} out of 5 stars`}>
                          {Array.from({ length: 5 }, (_, i) => (
                            <Star key={i} className={`size-4 ${i < r.rating ? "fill-gold text-gold" : "text-sand-deep"}`} aria-hidden="true" />
                          ))}
                        </span>
                        <span className="text-xs text-ink-mute">{formatShortDate(r.created_at.slice(0, 10))}</span>
                      </div>
                      {r.body && <p className="mt-2 leading-relaxed whitespace-pre-line text-ink-soft">{r.body}</p>}
                      <p className="mt-2 text-sm font-medium text-ink">{r.author_name} · completed a booking</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </Reveal>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-[1.75rem] border border-sand/80 bg-white/80 p-5 shadow-card sm:p-6">
            <p className="text-xs font-semibold tracking-[0.16em] text-gold-deep uppercase">Request a booking</p>
            <h2 className="font-display mt-1 text-2xl text-ink">Check a date with {vendor.business_name}</h2>
            <div className="mt-5">
              {isOwner ? (
                <p className="rounded-2xl bg-ivory-100 p-4 text-sm text-ink-soft ring-1 ring-sand/70">
                  This is your profile. Manage requests on your{" "}
                  <Link href="/vendor" className="font-medium text-maroon underline">
                    vendor dashboard
                  </Link>
                  .
                </p>
              ) : !live ? (
                <p className="text-sm text-ink-soft">Booking opens once this profile is approved.</p>
              ) : (
                <BookingRequestForm
                  vendorId={vendor.id}
                  vendorName={vendor.business_name}
                  services={services}
                  blocked={blocked.map((b) => b.day)}
                  today={today}
                  signedIn={!!viewer}
                  returnTo={`/vendors/${slug}`}
                  feeRate={SERVICE_FEE_RATE}
                />
              )}
            </div>
          </div>
        </aside>
      </div>
    </article>
  );
}
