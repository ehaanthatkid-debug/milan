"use client";

import { Search, Shirt, X } from "lucide-react";
import { useMemo, useState } from "react";
import { OutfitCard } from "@/components/cards/OutfitCard";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FilterChip, SelectPill } from "@/components/ui/Filters";
import { EmptyState } from "@/components/ui/States";
import { GARMENTS, canBuy, canRent, type ClosetListing } from "@/lib/closet";

export function ClosetExplorer({ listings }: { listings: ClosetListing[] }) {
  const cities = useMemo(() => Array.from(new Set(listings.map((l) => l.city))).sort(), [listings]);
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [mode, setMode] = useState("");
  const [city, setCity] = useState("");
  const [size, setSize] = useState("");

  const results = listings.filter((l) => {
    if (type !== "all" && l.garment_type !== type) return false;
    if (mode === "rent" && !canRent(l)) return false;
    if (mode === "buy" && !canBuy(l)) return false;
    if (city && l.city !== city) return false;
    if (size && !l.size_label.toLowerCase().includes(size.trim().toLowerCase())) return false;
    const needle = q.trim().toLowerCase();
    if (needle && ![l.title, l.description, l.color].join(" ").toLowerCase().includes(needle)) return false;
    return true;
  });
  const hasFilters = q || type !== "all" || mode || city || size;

  return (
    <>
      <div className="sticky top-16 z-30 mt-8 border-y border-sand/70 bg-ivory/90 backdrop-blur-xl lg:top-20">
        <div className="mx-auto max-w-[1400px] px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative flex h-11 flex-1 items-center rounded-full border border-sand bg-white/70 pr-2 pl-4 focus-within:border-maroon/40 lg:max-w-xs">
              <Search className="size-4 shrink-0 text-ink-mute" />
              <span className="sr-only">Search outfits</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search color, fabric, style" className="w-full bg-transparent px-3 text-[0.95rem] text-ink placeholder:text-ink-mute focus:outline-none" />
            </label>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-1 lg:px-0">
              {[{ id: "all", label: "All" }, ...GARMENTS].map((g) => (
                <FilterChip key={g.id} active={type === g.id} onClick={() => setType(g.id)} layoutGroup="closet-type">
                  {g.label}
                </FilterChip>
              ))}
            </div>
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <SelectPill label="Rent or buy" value={mode} onChange={setMode} options={[{ value: "", label: "Rent or buy" }, { value: "rent", label: "To rent" }, { value: "buy", label: "To buy" }]} />
            <SelectPill label="City" value={city} onChange={setCity} options={[{ value: "", label: "All cities" }, ...cities.map((c) => ({ value: c, label: c }))]} />
            <label className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-sand bg-white/50 px-3 text-sm text-ink-soft">
              Size
              <input value={size} onChange={(e) => setSize(e.target.value)} aria-label="Size" placeholder="Any" className="w-16 bg-transparent text-ink focus:outline-none" />
            </label>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setType("all");
                  setMode("");
                  setCity("");
                  setSize("");
                }}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-maroon hover:bg-maroon-soft"
              >
                <X className="size-4" /> Clear all
              </button>
            )}
          </div>
        </div>
      </div>
      <section className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-8">
        <p className="mb-5 text-sm text-ink-soft" aria-live="polite">
          <span className="font-semibold text-ink">{results.length}</span> {results.length === 1 ? "outfit" : "outfits"}
        </p>
        {listings.length === 0 ? (
          <EmptyState
            icon={<Shirt className="size-7" strokeWidth={1.6} />}
            title="The closet is just opening"
            description="Have a lehenga, saree, sherwani, or kids' outfit that's worn once or twice? List it to rent or sell. Every listing is reviewed first."
            action={<ButtonLink href="/closet/new">List an outfit</ButtonLink>}
          />
        ) : results.length === 0 ? (
          <EmptyState title="No outfits match" description="Try another size or type, or clear your filters." action={<Button onClick={() => setType("all")}>Show all types</Button>} />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {results.map((l) => (
              <OutfitCard key={l.id} listing={l} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
