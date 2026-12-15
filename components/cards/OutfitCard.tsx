import Image from "next/image";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { GARMENT_LABEL, canBuy, canRent, closetPhotos, type ClosetListing } from "@/lib/closet";
import { formatCents } from "@/lib/vendors";
import { cn } from "@/lib/utils";

export function OutfitCard({ listing, className }: { listing: ClosetListing; className?: string }) {
  const cover = closetPhotos(listing)[0];
  return (
    <Link href={`/closet/${listing.slug}`} className={cn("group block", className)}>
      <div className="relative aspect-[3/4] overflow-hidden rounded-3xl bg-ivory-200 shadow-card transition-shadow duration-500 group-hover:shadow-lift">
        {cover && (
          <Image src={cover} alt={listing.title} fill sizes="(min-width: 1024px) 320px, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.05]" />
        )}
        <span className="absolute top-3 left-3 rounded-full bg-ivory/95 px-2.5 py-1 text-[0.7rem] font-semibold text-ink">{GARMENT_LABEL[listing.garment_type]}</span>
        {listing.sold && <span className="absolute top-3 right-3 rounded-full bg-ink px-2.5 py-1 text-[0.7rem] font-semibold text-ivory">Sold</span>}
      </div>
      <div className="px-1 pt-3">
        <h3 className="font-display line-clamp-1 text-lg text-ink group-hover:text-maroon">{listing.title}</h3>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-soft">
          Size {listing.size_label} · <MapPin className="size-3.5 text-ink-mute" /> {listing.city}
        </p>
        <p className="mt-1.5 text-sm text-ink">
          {canRent(listing) && (
            <span>
              Rent <span className="font-semibold">{formatCents(listing.rent_price_cents!)}</span> / {listing.rental_days} days
            </span>
          )}
          {canRent(listing) && canBuy(listing) && <span className="text-ink-mute"> · </span>}
          {canBuy(listing) && (
            <span>
              Buy <span className="font-semibold">{formatCents(listing.sale_price_cents!)}</span>
            </span>
          )}
        </p>
      </div>
    </Link>
  );
}
