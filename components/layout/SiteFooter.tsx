import Link from "next/link";
import { MapPin } from "lucide-react";
import { MilanMark } from "@/components/brand/Logo";
import { OrnamentDivider } from "@/components/ui/Ornament";
import { BRAND } from "@/lib/brand";

const columns = [
  {
    title: "Explore",
    links: [
      { label: "Events", href: "/events" },
      { label: "Vendors", href: "/vendors" },
      { label: "Festive Closet", href: "/closet" },
      { label: "Calendar", href: "/calendar" },
      { label: "Free events", href: "/events?category=free" },
      { label: "Kids' events", href: "/events?age=kids" },
    ],
  },
  {
    title: BRAND.name,
    links: [
      { label: "About", href: "/about" },
      { label: "List an event", href: "/organizer" },
      { label: "Apply as a vendor", href: "/vendor" },
      { label: "List an outfit", href: "/closet/new" },
      { label: "Your profile", href: "/profile" },
    ],
  },
  {
    title: "Cities",
    links: [
      { label: "Seattle", href: "/events?city=Seattle" },
      { label: "Bellevue", href: "/events?city=Bellevue" },
      { label: "Redmond", href: "/events?city=Redmond" },
      { label: "Kirkland", href: "/events?city=Kirkland" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="relative mt-24 overflow-hidden bg-maroon-ink text-ivory print:hidden">
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-maroon/60 blur-3xl"
        aria-hidden="true"
      />
      <div className="relative mx-auto max-w-[1400px] px-4 pt-16 pb-32 sm:px-6 lg:px-8 lg:pt-20 lg:pb-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <div className="flex items-center gap-3">
              <MilanMark className="size-11 text-ivory" />
              <span className="font-display text-5xl font-semibold text-ivory">{BRAND.name}</span>
            </div>
            <p className="mt-5 max-w-sm text-lg leading-relaxed text-ivory/80">{BRAND.tagline}.</p>
            <p className="mt-2 text-sm tracking-wide text-ivory/50" lang="mul">
              {BRAND.scripts.join(" · ")}
            </p>
            <p className="mt-8 flex items-center gap-3 text-sm text-ivory/70">
              <MapPin className="size-4 text-saffron" /> Seattle and the Eastside, Washington
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {columns.map((col) => (
              <div key={col.title}>
                <h3 className="text-xs font-semibold tracking-[0.2em] text-saffron uppercase">{col.title}</h3>
                <ul className="mt-5 space-y-3">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <Link href={l.href} className="text-[0.95rem] text-ivory/75 transition-colors hover:text-ivory">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <OrnamentDivider className="mt-14 text-gold/70" />

        <p className="mt-8 text-sm text-ivory/55">
          © {new Date().getFullYear()} {BRAND.name}. Every event is reviewed before it&apos;s listed. Events marked Sample show how the
          site works and aren&apos;t real.
        </p>
      </div>
    </footer>
  );
}
