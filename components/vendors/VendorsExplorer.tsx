"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarCheck, CircleDollarSign, MapPin, Search, Star, Store, X } from "lucide-react";
import { useMemo, useState } from "react";
import { VendorCard, cheapest } from "@/components/cards/VendorCard";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FilterChip, SelectPill } from "@/components/ui/Filters";
import { EmptyState } from "@/components/ui/States";
import { CATEGORY_LABEL, VENDOR_CATEGORIES, vendorAreas, type Ratings, type Vendor, type VendorService } from "@/lib/vendors";
import { cn } from "@/lib/utils";

const PRICE_OPTIONS = [
  { value: "", label: "Any price" },
  { value: "10000", label: "Starts under $100" },
  { value: "50000", label: "Starts under $500" },
  { value: "100000", label: "Starts under $1,000" },
];

export function VendorsExplorer({
  vendors,
  services,
  blocked,
  ratings,
  today,
  initial,
}: {
  vendors: Vendor[];
  services: VendorService[];
  blocked: { vendor_id: string; day: string }[];
  ratings: Ratings;
  today: string;
  initial: { q?: string; category?: string; area?: string };
}) {
  const byVendor = useMemo(() => {
    const m: Record<string, VendorService[]> = {};
    for (const s of services) (m[s.vendor_id] ??= []).push(s);
    return m;
  }, [services]);
  const blockedSet = useMemo(() => new Set(blocked.map((b) => `${b.vendor_id}:${b.day}`)), [blocked]);
  const areas = useMemo(() => Array.from(new Set(vendors.flatMap(vendorAreas))).sort(), [vendors]);

  const [q, setQ] = useState(initial.q ?? "");
  const [category, setCategory] = useState(VENDOR_CATEGORIES.some((c) => c.id === initial.category) ? initial.category! : "all");
  const [area, setArea] = useState(areas.find((a) => a.toLowerCase() === initial.area?.toLowerCase()) ?? "");
  const [maxPrice, setMaxPrice] = useState("");
  const [date, setDate] = useState("");
  const [reviewedOnly, setReviewedOnly] = useState(false);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return vendors.filter((v) => {
      if (category !== "all" && v.category !== category) return false;
      if (area && !vendorAreas(v).includes(area)) return false;
      if (maxPrice) {
        const from = cheapest(byVendor[v.id] ?? []);
        if (!from || from.price_cents >= Number(maxPrice)) return false;
      }
      if (date && blockedSet.has(`${v.id}:${date}`)) return false;
      if (reviewedOnly && !ratings[v.id]?.total) return false;
      if (needle) {
        const hay = [v.business_name, v.tagline, v.description, CATEGORY_LABEL[v.category], ...vendorAreas(v), ...(byVendor[v.id] ?? []).map((s) => s.name)]
          .join(" ")
          .toLowerCase();
        return needle.split(/\s+/).every((w) => hay.includes(w));
      }
      return true;
    });
  }, [vendors, q, category, area, maxPrice, date, reviewedOnly, byVendor, blockedSet, ratings]);

  const hasFilters = q.trim() !== "" || category !== "all" || area !== "" || maxPrice !== "" || date !== "" || reviewedOnly;
  function clearAll() {
    setQ("");
    setCategory("all");
    setArea("");
    setMaxPrice("");
    setDate("");
    setReviewedOnly(false);
  }

  return (
    <>
      <div className="sticky top-16 z-30 mt-8 border-y border-sand/70 bg-ivory/90 backdrop-blur-xl lg:top-20">
        <div className="mx-auto max-w-[1400px] px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative flex h-11 flex-1 items-center rounded-full border border-sand bg-white/70 pr-2 pl-4 transition-colors focus-within:border-maroon/40 focus-within:bg-white lg:max-w-xs">
              <Search className="size-4 shrink-0 text-ink-mute" />
              <span className="sr-only">Search vendors</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search vendors and services"
                className="w-full bg-transparent px-3 text-[0.95rem] text-ink placeholder:text-ink-mute focus:outline-none"
              />
            </label>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-1 lg:px-0">
              {[{ id: "all", label: "All" }, ...VENDOR_CATEGORIES].map((c) => (
                <FilterChip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)} layoutGroup="vendor-cat">
                  {c.label}
                </FilterChip>
              ))}
            </div>
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <SelectPill
              label="Area"
              value={area}
              onChange={setArea}
              options={[{ value: "", label: "Any area" }, ...areas.map((a) => ({ value: a, label: a }))]}
              icon={<MapPin className="pointer-events-none size-4" />}
            />
            <SelectPill label="Price" value={maxPrice} onChange={setMaxPrice} options={PRICE_OPTIONS} icon={<CircleDollarSign className="pointer-events-none size-4" />} />
            <label className={cn("inline-flex h-10 shrink-0 items-center gap-2 rounded-full border bg-white/50 px-3 text-sm", date ? "border-maroon/40 text-maroon" : "border-sand text-ink-soft")}>
              <CalendarCheck className="size-4" />
              <span className="sr-only sm:not-sr-only">Available on</span>
              <input type="date" aria-label="Available on" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="bg-transparent text-ink focus:outline-none" />
            </label>
            <button
              type="button"
              aria-pressed={reviewedOnly}
              onClick={() => setReviewedOnly(!reviewedOnly)}
              className={cn(
                "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors",
                reviewedOnly ? "border-gold bg-saffron-soft text-maroon-ink" : "border-sand bg-white/50 text-ink-soft hover:border-gold/60",
              )}
            >
              <Star className="size-4" /> Has reviews
            </button>
            <AnimatePresence>
              {hasFilters && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  onClick={clearAll}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-maroon hover:bg-maroon-soft"
                >
                  <X className="size-4" /> Clear all
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <p className="mb-5 text-sm text-ink-soft" aria-live="polite">
          <span className="font-semibold text-ink">{results.length}</span> {results.length === 1 ? "vendor" : "vendors"}
          {date ? " available that day" : ""}
        </p>
        {vendors.length === 0 ? (
          <EmptyState
            icon={<Store className="size-7" strokeWidth={1.6} />}
            title="Vendors are just getting started"
            description="Milan only lists vendors who've applied and been approved. Run a catering, DJ, dhol, mehndi, makeup, decor, photography, planning, or boutique business? Apply to be listed."
            action={<ButtonLink href="/vendor">Apply as a vendor</ButtonLink>}
          />
        ) : results.length === 0 ? (
          <EmptyState title="No vendors match those filters" description="Try another area or date, or clear your filters." action={<Button onClick={clearAll}>Clear all filters</Button>} />
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-6">
            {results.map((v) => (
              <VendorCard key={v.id} vendor={v} services={byVendor[v.id] ?? []} rating={ratings[v.id]} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
