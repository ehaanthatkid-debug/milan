import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRight, MapPin, ShieldCheck, Shirt, Store, Ticket } from "lucide-react";
import { photos } from "@/data/images";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { Eyebrow, SectionHeading } from "@/components/ui/SectionHeading";
import { Ornament } from "@/components/ui/Ornament";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "About",
  description: `${BRAND.name} is where people in the Seattle area find South Asian events, for every tradition in the community.`,
};

const howItWorks = [
  { icon: Ticket, title: "Find events", text: "Search by tradition, category, date, price, age, and city; see them on a map or calendar; RSVP free and follow organizers." },
  { icon: Store, title: "Book vendors", text: "Prices and open dates up front. Send a request, the vendor accepts or declines, and you pay through Milan to confirm." },
  { icon: Shirt, title: "Rent or buy outfits", text: "Lehengas, sarees, sherwanis, and kids' wear from people nearby. Deposits are a card hold, released when it comes back." },
  { icon: ShieldCheck, title: "Reviewed and protected", text: "Admins approve every organizer, vendor, event, and listing. Payments run through Stripe; Milan never sees your card." },
];

const calendar = [
  { months: "Jan", items: ["Lohri", "Pongal", "Makar Sankranti"] },
  { months: "Feb – Mar", items: ["Ramadan", "Eid al-Fitr", "Holi"] },
  { months: "Apr", items: ["Vaisakhi", "Pohela Boishakh", "Puthandu"] },
  { months: "May – Jun", items: ["Eid al-Adha", "Buddha Purnima"] },
  { months: "Aug – Sep", items: ["Independence Days", "Raksha Bandhan", "Onam"] },
  { months: "Oct", items: ["Navratri", "Durga Puja", "Dussehra"] },
  { months: "Nov", items: ["Diwali", "Bandi Chhor Divas", "Gurpurab"] },
  { months: "Dec", items: ["Christmas", "Wedding season"] },
];

const cities = ["Seattle", "Bellevue", "Redmond", "Sammamish", "Kirkland"];

export default function AboutPage() {
  return (
    <>
      <section className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-10">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div>
            <Eyebrow>About {BRAND.name}</Eyebrow>
            <h1 className="font-display mt-4 text-[2.7rem] leading-[1.02] text-balance text-ink sm:text-6xl lg:text-[4.2rem]">
              One place for South Asian celebrations in <em className="text-maroon">Seattle.</em>
            </h1>
            <p className="mt-5 text-lg text-ink-mute" lang="mul">
              {BRAND.scripts.join(" · ")} <span className="text-ink-soft">— “coming together”</span>
            </p>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
              {BRAND.name} is where people in the Seattle area find South Asian events, book the vendors behind them, and rent or buy
              festive wear. It&apos;s for every tradition in the community — Hindu, Muslim, Sikh, Christian, Jain, Buddhist, and secular — and every part of the diaspora, from
              India and Pakistan to Bangladesh, Sri Lanka, and Nepal.
            </p>
          </div>
          <div className="relative">
            <div className="relative aspect-[5/4] overflow-hidden rounded-[2rem] shadow-lift lg:rounded-[2.5rem]">
              <Image
                src={photos.seattleRainier}
                alt="The Seattle skyline and Space Needle with Mount Rainier at sunset"
                fill
                preload
                sizes="(min-width: 1024px) 700px, 100vw"
                className="object-cover"
              />
            </div>
            <div className="absolute -bottom-6 left-4 flex items-center gap-3 rounded-2xl bg-ivory px-4 py-3 shadow-float ring-1 ring-sand sm:left-8">
              <span className="grid size-10 place-items-center rounded-full bg-maroon text-ivory">
                <MapPin className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">Seattle and the Eastside</p>
                <p className="text-xs text-ink-mute">{cities.join(" · ")}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-4 pt-24 sm:px-6 lg:px-8 lg:pt-32">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
          <Reveal>
            <Eyebrow>Why it exists</Eyebrow>
            <h2 className="font-display mt-3 text-4xl leading-[1.05] text-ink sm:text-5xl">
              Good events are <em className="text-maroon">too easy to miss.</em>
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="space-y-5 text-[1.05rem] leading-relaxed text-ink-soft">
              <p>
                South Asian events in the Seattle area are spread across WhatsApp forwards, Instagram stories, and flyers at
                community centers. If you&apos;re new to the area, or not in the right group chat, you often hear about a
                festival after it&apos;s over.
              </p>
              <p>Organizers have the opposite problem: it&apos;s hard to reach people outside the circles they already know.</p>
              <p>Booking vendors is slow for the same reason: prices usually aren&apos;t listed, and checking a date takes a phone call. And most festive outfits are worn once or twice.</p>
              <p className="font-medium text-ink">
                {BRAND.name} puts events, vendors, and outfits in one place, with clear prices and dates, and every listing reviewed.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-4 pt-24 sm:px-6 lg:px-8 lg:pt-32">
        <Reveal>
          <SectionHeading eyebrow="How it works" title={<>Events, vendors, and <em>festive wear</em></>} />
        </Reveal>
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {howItWorks.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} delay={i * 0.06}>
              <div className="h-full rounded-3xl border border-sand/80 bg-white/60 p-6 shadow-card">
                <span className="grid size-12 place-items-center rounded-2xl bg-maroon-soft text-maroon">
                  <Icon className="size-5" />
                </span>
                <p className="font-display mt-5 text-2xl text-ink">{title}</p>
                <p className="mt-2 leading-relaxed text-ink-soft">{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-4 pt-24 sm:px-6 lg:px-8 lg:pt-32">
        <Reveal>
          <SectionHeading
            eyebrow="Every tradition"
            title={<>Something to celebrate <em>almost every month</em></>}
            description="The calendar isn't just Diwali season. These are some of the festivals and occasions the community celebrates through the year."
          />
        </Reveal>
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
          {calendar.map((c, i) => (
            <Reveal key={c.months} delay={i * 0.04}>
              <div className="h-full rounded-2xl border border-sand/80 bg-white/55 p-4 sm:p-5">
                <p className="text-xs font-semibold tracking-[0.16em] text-gold-deep uppercase">{c.months}</p>
                <ul className="mt-2.5 space-y-1">
                  {c.items.map((item) => (
                    <li key={item} className="font-display text-lg leading-snug text-ink">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="mt-4 text-sm text-ink-mute">Islamic and lunar-calendar holidays move from year to year.</p>
      </section>

      <section id="partners" className="mx-auto max-w-[1400px] scroll-mt-24 px-4 pt-24 sm:px-6 lg:px-8 lg:pt-32">
        <div className="grid grid-cols-1 gap-10 rounded-[2rem] bg-ivory-100 p-6 ring-1 ring-sand/70 sm:p-10 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-14 lg:rounded-[2.5rem] lg:p-16">
          <Reveal>
            <Eyebrow>List with Milan</Eyebrow>
            <h2 className="font-display mt-3 text-4xl leading-[1.05] text-ink sm:text-5xl">
              Listing is <em className="text-maroon">free.</em>
            </h2>
            <p className="mt-5 max-w-xl leading-relaxed text-ink-soft">
              Organizers, vendors, and people with outfits to share list for free, after a quick review. When you sell tickets, take a paid booking, or rent out an
              outfit through Milan, the buyer pays a 6% service fee on top and your full price goes to you.
            </p>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="flex flex-col gap-3">
              <ButtonLink href="/organizer" size="lg">
                <Ornament className="size-3" /> List an event <ArrowRight className="size-4" />
              </ButtonLink>
              <ButtonLink href="/vendor" variant="outline" size="lg">
                Apply as a vendor
              </ButtonLink>
              <ButtonLink href="/closet/new" variant="outline" size="lg">
                List an outfit
              </ButtonLink>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
