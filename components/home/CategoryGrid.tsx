import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { photos } from "@/data/images";
import type { Category } from "@/lib/supabase/types";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";

/** A photo for each category we seed; new categories fall back to festival lights. */
const CATEGORY_PHOTOS: Record<string, string> = {
  garba: photos.garbaTwirl,
  diwali: photos.diyasWarm,
  eid: photos.lampsBazaar,
  holi: photos.holiCrowd,
  vaisakhi: photos.gatkaWheel,
  "music-arts": photos.classicalDancers,
  wedding: photos.mandapOutdoor,
  collegiate: photos.dholProcession,
};

export function CategoryGrid({ categories }: { categories: Category[] }) {
  return (
    <section className="mx-auto max-w-[1400px] px-4 pt-16 sm:px-6 lg:px-8 lg:pt-24">
      <Reveal>
        <SectionHeading
          eyebrow="Browse by occasion"
          title={
            <>
              Every tradition, <em>all year</em>
            </>
          }
          description="Navratri and Diwali in the fall, Ramadan, Eid, and Holi in the spring, Vaisakhi and Pohela Boishakh in April, and weddings and campus shows in between."
        />
      </Reveal>
      <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
        {categories.map((c, i) => (
          <Reveal key={c.id} delay={(i % 4) * 0.06}>
            <Link
              href={`/events?category=${c.id}`}
              className="group relative flex aspect-[4/3] overflow-hidden rounded-3xl bg-maroon-ink shadow-card transition-shadow duration-500 hover:shadow-lift"
            >
              <Image
                src={CATEGORY_PHOTOS[c.id] ?? photos.bokehLights}
                alt=""
                fill
                sizes="(min-width: 1024px) 340px, 50vw"
                className="object-cover transition-transform duration-[1200ms] ease-[var(--ease-soft)] group-hover:scale-[1.07]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-maroon-ink/85 via-maroon-ink/20 to-transparent" />
              <span className="absolute top-3 right-3 grid size-9 place-items-center rounded-full border border-ivory/30 text-ivory transition-all duration-500 group-hover:rotate-45 group-hover:border-saffron group-hover:bg-saffron group-hover:text-maroon-ink">
                <ArrowUpRight className="size-4" />
              </span>
              <span className="font-display relative mt-auto p-4 text-xl text-ivory sm:p-5 sm:text-2xl">{c.name}</span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
