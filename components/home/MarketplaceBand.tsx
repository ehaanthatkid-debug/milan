import { ArrowRight, Shirt, Store } from "lucide-react";
import { OutfitCard } from "@/components/cards/OutfitCard";
import { VendorCard } from "@/components/cards/VendorCard";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { ClosetListing } from "@/lib/closet";
import type { Ratings, Vendor, VendorService } from "@/lib/vendors";

/** Real vendors and outfits only. Until there are some, it invites people to list. */
export function MarketplaceBand({
  vendors,
  services,
  ratings,
  outfits,
}: {
  vendors: Vendor[];
  services: VendorService[];
  ratings: Ratings;
  outfits: ClosetListing[];
}) {
  const byVendor = (id: string) => services.filter((s) => s.vendor_id === id);
  return (
    <section className="mx-auto max-w-[1400px] px-4 pt-20 sm:px-6 lg:px-8 lg:pt-28">
      <Reveal>
        <SectionHeading
          eyebrow="Vendors and the Festive Closet"
          title={
            <>
              Book the people, <em>borrow the outfit</em>
            </>
          }
          description="Caterers, DJs, dhol, mehndi, makeup, decor, photographers, planners, and boutiques with prices up front. And lehengas, sarees, and sherwanis to rent or buy from people nearby."
        />
      </Reveal>

      {vendors.length > 0 ? (
        <div className="mt-10">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-2xl text-ink">Vendors</h3>
            <ButtonLink href="/vendors" variant="outline" size="sm">
              All vendors <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {vendors.slice(0, 3).map((v) => (
              <VendorCard key={v.id} vendor={v} services={byVendor(v.id)} rating={ratings[v.id]} />
            ))}
          </div>
        </div>
      ) : null}

      {outfits.length > 0 ? (
        <div className="mt-14">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-2xl text-ink">New in the Festive Closet</h3>
            <ButtonLink href="/closet" variant="outline" size="sm">
              Browse the closet <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4">
            {outfits.slice(0, 4).map((l) => (
              <OutfitCard key={l.id} listing={l} />
            ))}
          </div>
        </div>
      ) : null}

      {(vendors.length === 0 || outfits.length === 0) && (
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
          {vendors.length === 0 && (
            <div className="flex flex-col rounded-[1.75rem] border border-sand/80 bg-white/70 p-6">
              <span className="grid size-11 place-items-center rounded-2xl bg-maroon-soft text-maroon">
                <Store className="size-5" />
              </span>
              <p className="font-display mt-4 text-2xl text-ink">Vendors are joining</p>
              <p className="mt-1 flex-1 text-ink-soft">Run a catering, DJ, dhol, mehndi, makeup, decor, photography, planning, or boutique business? Apply to be listed. It&apos;s free.</p>
              <ButtonLink href="/vendor" size="sm" className="mt-5 self-start">
                Apply as a vendor
              </ButtonLink>
            </div>
          )}
          {outfits.length === 0 && (
            <div className="flex flex-col rounded-[1.75rem] border border-sand/80 bg-white/70 p-6">
              <span className="grid size-11 place-items-center rounded-2xl bg-maroon-soft text-maroon">
                <Shirt className="size-5" />
              </span>
              <p className="font-display mt-4 text-2xl text-ink">The closet is opening</p>
              <p className="mt-1 flex-1 text-ink-soft">Have a lehenga, saree, sherwani, or kids&apos; outfit that&apos;s been worn once or twice? Rent it out or sell it.</p>
              <ButtonLink href="/closet/new" size="sm" className="mt-5 self-start">
                List an outfit
              </ButtonLink>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
