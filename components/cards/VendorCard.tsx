import Image from "next/image";
import Link from "next/link";
import { MapPin, Star } from "lucide-react";
import { photos } from "@/data/images";
import { CATEGORY_LABEL, UNIT_LABEL, formatCents, vendorPhotos, type Vendor, type VendorCategory, type VendorService } from "@/lib/vendors";
import { cn } from "@/lib/utils";

/** Stock photos for vendors who haven't uploaded their own yet. */
export const CATEGORY_PHOTO: Record<VendorCategory, string> = {
  catering: photos.feastSpread,
  dj: photos.djBooth,
  dhol: photos.dholPlayer,
  mehndi: photos.mehndiHands,
  makeup: photos.mehndiBridal,
  decorator: photos.marigoldGarlands,
  photographer: photos.coupleGoldenLights,
  planner: photos.mandapOutdoor,
  boutique: photos.lehengaBridalRed,
};

export function vendorCover(v: Vendor) {
  return vendorPhotos(v)[0] ?? CATEGORY_PHOTO[v.category];
}

export function RatingLine({ rating, className }: { rating?: { average: number; total: number }; className?: string }) {
  if (!rating?.total) return <span className={cn("text-sm text-ink-mute", className)}>No reviews yet</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm text-ink", className)}>
      <Star className="size-4 fill-gold text-gold" aria-hidden="true" />
      <span className="font-semibold">{rating.average.toFixed(1)}</span>
      <span className="text-ink-mute">
        ({rating.total} {rating.total === 1 ? "review" : "reviews"})
      </span>
    </span>
  );
}

export function cheapest(services: VendorService[]) {
  return services.reduce<VendorService | undefined>((min, s) => (!min || s.price_cents < min.price_cents ? s : min), undefined);
}

export function VendorCard({
  vendor,
  services,
  rating,
  className,
}: {
  vendor: Vendor;
  services: VendorService[];
  rating?: { average: number; total: number };
  className?: string;
}) {
  const from = cheapest(services);
  return (
    <Link href={`/vendors/${vendor.slug}`} className={cn("group block", className)}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-ivory-200 shadow-card transition-shadow duration-500 group-hover:shadow-lift">
        <Image
          src={vendorCover(vendor)}
          alt={vendor.business_name}
          fill
          sizes="(min-width: 1024px) 420px, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-700 ease-[var(--ease-soft)] group-hover:scale-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-maroon-ink/55 via-transparent to-transparent" />
        <span className="absolute bottom-3 left-3 rounded-full bg-maroon-ink/45 px-3 py-1 text-xs font-medium tracking-wide text-ivory backdrop-blur-md">
          {CATEGORY_LABEL[vendor.category]}
        </span>
      </div>
      <div className="px-1 pt-4">
        <h3 className="font-display line-clamp-1 text-[1.3rem] leading-snug text-ink transition-colors group-hover:text-maroon">{vendor.business_name}</h3>
        {vendor.tagline && <p className="mt-1 line-clamp-1 text-sm text-ink-soft">{vendor.tagline}</p>}
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink-soft">
          <MapPin className="size-3.5 shrink-0 text-ink-mute" />
          <span className="truncate">
            {vendor.base_city}
            {vendor.service_areas.length > 0 && ` · serves ${vendor.service_areas.filter((a) => a !== vendor.base_city).slice(0, 3).join(", ")}`}
          </span>
        </p>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-sand/80 pt-3 text-sm">
          {from ? (
            <span className="text-ink-soft">
              From <span className="font-semibold text-ink">{formatCents(from.price_cents)}</span> {UNIT_LABEL[from.unit]}
            </span>
          ) : (
            <span className="text-ink-mute">Prices on request</span>
          )}
          <RatingLine rating={rating} />
        </div>
      </div>
    </Link>
  );
}
