"use client";

import { useRouter } from "next/navigation";
import { ImagePlus, Info, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { CITY_SUGGESTIONS } from "@/lib/events";
import { CLOSET_PHOTO_BUCKET, CONDITION_LABEL, GARMENTS, type ClosetListing, type GarmentType } from "@/lib/closet";
import type { Enums } from "@/lib/supabase/database.types";
import { storageUrl } from "@/lib/vendors";
import { Field, FormError, FormSection, SubmitButton, inputClass, selectClass, textareaClass } from "@/components/ui/Form";

const MAX_PHOTOS = 8;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
type Mode = Enums<"listing_mode">;
type Condition = Enums<"garment_condition">;
type Photo = { path?: string; file?: File; preview: string };

const dollars = (cents: number | null | undefined) => (cents == null ? "" : String(cents / 100));
const toCents = (s: string) => Math.round(Number(s) * 100);

/** Lists an outfit to rent, sell, or both. An admin approves each listing; edits go back to review. */
export function ClosetListingForm({ userId, listing }: { userId: string; listing?: ClosetListing }) {
  const router = useRouter();
  const [title, setTitle] = useState(listing?.title ?? "");
  const [garment, setGarment] = useState<GarmentType>(listing?.garment_type ?? "lehenga");
  const [description, setDescription] = useState(listing?.description ?? "");
  const [size, setSize] = useState(listing?.size_label ?? "");
  const [sizeNotes, setSizeNotes] = useState(listing?.size_notes ?? "");
  const [color, setColor] = useState(listing?.color ?? "");
  const [condition, setCondition] = useState<Condition>(listing?.condition ?? "gently_used");
  const [mode, setMode] = useState<Mode>(listing?.mode ?? "rent");
  const [rentPrice, setRentPrice] = useState(dollars(listing?.rent_price_cents));
  const [rentalDays, setRentalDays] = useState(String(listing?.rental_days ?? 4));
  const [deposit, setDeposit] = useState(dollars(listing?.deposit_cents ?? 0));
  const [salePrice, setSalePrice] = useState(dollars(listing?.sale_price_cents));
  const [city, setCity] = useState(listing?.city ?? "");
  const [pickup, setPickup] = useState(listing?.allows_pickup ?? true);
  const [shipping, setShipping] = useState(listing?.allows_shipping ?? false);
  const [shippingPrice, setShippingPrice] = useState(dollars(listing?.shipping_cents ?? 0));
  const [photos, setPhotos] = useState<Photo[]>((listing?.photo_paths ?? []).map((path) => ({ path, preview: storageUrl(CLOSET_PHOTO_BUCKET, path) })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rents = mode === "rent" || mode === "both";
  const sells = mode === "sell" || mode === "both";

  function addPhotos(files: FileList | null) {
    if (!files) return;
    const next: Photo[] = [];
    for (const f of Array.from(files)) {
      if (!PHOTO_TYPES.includes(f.type)) return setError("Use JPG, PNG, or WebP photos.");
      if (f.size > 5 * 1024 * 1024) return setError(`${f.name} is over 5 MB.`);
      next.push({ file: f, preview: URL.createObjectURL(f) });
    }
    setError(null);
    setPhotos((list) => [...list, ...next].slice(0, MAX_PHOTOS));
  }

  function problem(): string | null {
    if (title.trim().length < 4) return "Give the outfit a title (at least 4 characters).";
    if (!size.trim()) return "Add the size.";
    if (city.trim().length < 2) return "Add your city.";
    if (rents) {
      const p = toCents(rentPrice);
      if (!(p >= 500 && p <= 500000)) return "Rental price should be between $5 and $5,000.";
      const d = toCents(deposit);
      if (!(d >= 0 && d <= 500000)) return "Deposit should be between $0 and $5,000.";
    }
    if (sells && !(toCents(salePrice) >= 500 && toCents(salePrice) <= 1000000)) return "Sale price should be between $5 and $10,000.";
    if (!pickup && !shipping) return "Choose local pickup, shipping, or both.";
    if (shipping && !(toCents(shippingPrice) >= 0 && toCents(shippingPrice) <= 10000)) return "Shipping should be between $0 and $100.";
    if (photos.length === 0) return "Add at least one photo.";
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = problem();
    if (p) return setError(p);
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const paths: string[] = [];
    for (const ph of photos) {
      if (ph.path) {
        paths.push(ph.path);
        continue;
      }
      const f = ph.file!;
      const path = `${userId}/${crypto.randomUUID()}.${f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg"}`;
      const { error: upErr } = await supabase.storage.from(CLOSET_PHOTO_BUCKET).upload(path, f, { contentType: f.type });
      if (upErr) {
        setBusy(false);
        return setError("A photo didn't upload. Check your connection and try again.");
      }
      paths.push(path);
    }
    const payload = {
      title: title.trim(),
      garment_type: garment,
      description: description.trim(),
      size_label: size.trim(),
      size_notes: sizeNotes.trim(),
      color: color.trim(),
      condition,
      mode,
      rent_price_cents: rents ? toCents(rentPrice) : null,
      rental_days: rents ? Number(rentalDays) : null,
      deposit_cents: rents ? toCents(deposit) : 0,
      sale_price_cents: sells ? toCents(salePrice) : null,
      city: city.trim(),
      allows_pickup: pickup,
      allows_shipping: shipping,
      shipping_cents: shipping ? toCents(shippingPrice) : 0,
      photo_paths: paths,
    };
    const { error: saveErr } = listing
      ? await supabase.from("closet_listings").update(payload).eq("id", listing.id)
      : await supabase.from("closet_listings").insert(payload);
    if (saveErr) {
      setBusy(false);
      const fresh = paths.filter((x) => !listing?.photo_paths.includes(x));
      if (fresh.length) await supabase.storage.from(CLOSET_PHOTO_BUCKET).remove(fresh);
      return setError("That didn't save. Check the details and try again.");
    }
    const dropped = (listing?.photo_paths ?? []).filter((x) => !paths.includes(x));
    if (dropped.length) await supabase.storage.from(CLOSET_PHOTO_BUCKET).remove(dropped);
    router.push("/closet/mine?saved=1");
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <FormSection title="The outfit">
        <Field label="Title" required className="sm:col-span-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className={inputClass} placeholder="e.g. Maroon velvet bridal lehenga" />
        </Field>
        <Field label="Type" required>
          <select value={garment} onChange={(e) => setGarment(e.target.value as GarmentType)} className={selectClass}>
            {GARMENTS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Condition">
          <select value={condition} onChange={(e) => setCondition(e.target.value as Condition)} className={selectClass}>
            {Object.entries(CONDITION_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Size" required hint="e.g. M, 40, or Kids 6–7">
          <input value={size} onChange={(e) => setSize(e.target.value)} maxLength={30} className={inputClass} />
        </Field>
        <Field label="Color">
          <input value={color} onChange={(e) => setColor(e.target.value)} maxLength={40} className={inputClass} />
        </Field>
        <Field label="Fit notes" hint="Measurements, alterations, height" className="sm:col-span-2">
          <input value={sizeNotes} onChange={(e) => setSizeNotes(e.target.value)} maxLength={200} className={inputClass} />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={4} className={textareaClass} />
        </Field>
      </FormSection>

      <FormSection title="Rent, sell, or both">
        <Field label="Offer it for" className="sm:col-span-2">
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className={selectClass}>
            <option value="rent">Rent only</option>
            <option value="sell">Sell only</option>
            <option value="both">Rent or sell</option>
          </select>
        </Field>
        {rents && (
          <>
            <Field label="Rental price (USD)" required>
              <input type="number" min={5} step="0.01" value={rentPrice} onChange={(e) => setRentPrice(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Rental length" hint="Up to 4 days">
              <select value={rentalDays} onChange={(e) => setRentalDays(e.target.value)} className={selectClass}>
                {[1, 2, 3, 4].map((d) => (
                  <option key={d} value={d}>
                    {d} {d === 1 ? "day" : "days"}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Refundable deposit (USD)" hint="Held on the renter's card, then released">
              <input type="number" min={0} step="0.01" value={deposit} onChange={(e) => setDeposit(e.target.value)} className={inputClass} />
            </Field>
          </>
        )}
        {sells && (
          <Field label="Sale price (USD)" required>
            <input type="number" min={5} step="0.01" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} className={inputClass} />
          </Field>
        )}
      </FormSection>

      <FormSection title="Pickup and shipping">
        <Field label="Your city" required>
          <input value={city} onChange={(e) => setCity(e.target.value)} list="closet-cities" maxLength={60} className={inputClass} />
          <datalist id="closet-cities">
            {CITY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <div className="space-y-2 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={pickup} onChange={(e) => setPickup(e.target.checked)} className="size-4 accent-maroon" /> Local pickup
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={shipping} onChange={(e) => setShipping(e.target.checked)} className="size-4 accent-maroon" /> I can ship it
          </label>
        </div>
        {shipping && (
          <Field label="Shipping charge (USD)">
            <input type="number" min={0} step="0.01" value={shippingPrice} onChange={(e) => setShippingPrice(e.target.value)} className={inputClass} />
          </Field>
        )}
      </FormSection>

      <FormSection title="Photos" description={`Up to ${MAX_PHOTOS}. Show the full outfit, the details, and any wear. Only use photos you took.`}>
        <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
          {photos.map((p, i) => (
            <div key={p.preview} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-ivory-200 ring-1 ring-sand">
              {/* eslint-disable-next-line @next/next/no-img-element -- local previews and storage URLs */}
              <img src={p.preview} alt={`Photo ${i + 1}`} className="size-full object-cover" />
              <button type="button" onClick={() => setPhotos((l) => l.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`} className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-ink/70 text-ivory hover:bg-ink">
                <X className="size-4" />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-sand-deep bg-white/60 text-sm text-ink-soft hover:border-maroon/40">
              <ImagePlus className="size-6 text-maroon" />
              Add photos
              <input type="file" multiple accept={PHOTO_TYPES.join(",")} className="sr-only" onChange={(e) => addPhotos(e.target.files)} />
            </label>
          )}
        </div>
      </FormSection>

      <div className="rounded-2xl border border-gold/40 bg-saffron-soft/70 p-4 text-sm leading-relaxed text-maroon-ink">
        <p className="flex gap-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          An admin reviews every listing before it&apos;s public. To get paid, set up payouts once. Renters pay the rental plus Milan&apos;s 6% fee; you receive the full
          rental price. The deposit is held on their card at handoff and released when you confirm the return.
        </p>
      </div>
      <FormError>{error}</FormError>
      <SubmitButton busy={busy}>{listing ? "Save and send for review" : "Submit for review"}</SubmitButton>
    </form>
  );
}
