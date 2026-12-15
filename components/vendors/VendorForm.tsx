"use client";

import { useRouter } from "next/navigation";
import { ImagePlus, Info, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { CITY_SUGGESTIONS } from "@/lib/events";
import { VENDOR_CATEGORIES, VENDOR_PHOTO_BUCKET, storageUrl, type Vendor, type VendorCategory } from "@/lib/vendors";
import { Field, FormError, FormSection, SubmitButton, inputClass, isWebUrl, selectClass, textareaClass } from "@/components/ui/Form";
import { cn } from "@/lib/utils";

const MAX_PHOTOS = 8;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const INSTAGRAM = /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]+\/?$/i;

type Photo = { path?: string; file?: File; preview: string };

/** Applies to be a vendor, or edits the profile (which sends it back to review). */
export function VendorForm({ userId, vendor }: { userId: string; vendor?: Vendor }) {
  const router = useRouter();
  const [name, setName] = useState(vendor?.business_name ?? "");
  const [category, setCategory] = useState<VendorCategory>(vendor?.category ?? "catering");
  const [tagline, setTagline] = useState(vendor?.tagline ?? "");
  const [description, setDescription] = useState(vendor?.description ?? "");
  const [baseCity, setBaseCity] = useState(vendor?.base_city ?? "");
  const [areas, setAreas] = useState<string[]>(vendor?.service_areas ?? []);
  const [customArea, setCustomArea] = useState("");
  const [instagram, setInstagram] = useState(vendor?.instagram_url ?? "");
  const [website, setWebsite] = useState(vendor?.website_url ?? "");
  const [photos, setPhotos] = useState<Photo[]>((vendor?.photo_paths ?? []).map((path) => ({ path, preview: storageUrl(VENDOR_PHOTO_BUCKET, path) })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleArea(a: string) {
    setAreas((list) => (list.includes(a) ? list.filter((x) => x !== a) : list.length >= 20 ? list : [...list, a]));
  }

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

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Add your business name.");
    if (baseCity.trim().length < 2) return setError("Add the city you're based in.");
    if (instagram && !INSTAGRAM.test(instagram.trim())) return setError("The Instagram link should look like https://instagram.com/yourbusiness");
    if (website && !isWebUrl(website)) return setError("The website should start with https://");
    if (photos.length === 0) return setError("Add at least one photo of your work.");
    setBusy(true);
    setError(null);
    const supabase = createClient();

    const uploaded: string[] = [];
    for (const p of photos) {
      if (p.path) {
        uploaded.push(p.path);
        continue;
      }
      const f = p.file!;
      const path = `${userId}/${crypto.randomUUID()}.${f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg"}`;
      const { error: upErr } = await supabase.storage.from(VENDOR_PHOTO_BUCKET).upload(path, f, { contentType: f.type });
      if (upErr) {
        setBusy(false);
        return setError("A photo didn't upload. Check your connection and try again.");
      }
      uploaded.push(path);
    }

    const payload = {
      business_name: name.trim(),
      category,
      tagline: tagline.trim(),
      description: description.trim(),
      base_city: baseCity.trim(),
      service_areas: areas.filter((a) => a !== baseCity.trim()),
      instagram_url: instagram.trim() || null,
      website_url: website.trim() || null,
      photo_paths: uploaded,
    };
    const { error: saveErr } = vendor
      ? await supabase.from("vendors").update(payload).eq("id", vendor.id)
      : await supabase.from("vendors").insert(payload);
    if (saveErr) {
      setBusy(false);
      const fresh = uploaded.filter((p) => !vendor?.photo_paths.includes(p));
      if (fresh.length) await supabase.storage.from(VENDOR_PHOTO_BUCKET).remove(fresh);
      return setError(saveErr.code === "23505" ? "You already have a vendor profile." : "That didn't save. Check the details and try again.");
    }
    const dropped = (vendor?.photo_paths ?? []).filter((p) => !uploaded.includes(p));
    if (dropped.length) await supabase.storage.from(VENDOR_PHOTO_BUCKET).remove(dropped);
    router.push("/vendor?saved=1");
    router.refresh();
  }

  const suggested = Array.from(new Set([...CITY_SUGGESTIONS, ...areas]));

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <FormSection title="Your business">
        <Field label="Business name" required>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={inputClass} />
        </Field>
        <Field label="Category" required>
          <select value={category} onChange={(e) => setCategory(e.target.value as VendorCategory)} className={selectClass}>
            {VENDOR_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tagline" hint={`${tagline.length}/140`} className="sm:col-span-2">
          <input value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={140} className={inputClass} placeholder="e.g. Bridal and party mehndi on the Eastside" />
        </Field>
        <Field label="About your work" hint={`${description.length}/3000`} className="sm:col-span-2">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={3000} rows={5} className={textareaClass} />
        </Field>
      </FormSection>

      <FormSection title="Where you work">
        <Field label="Based in" required>
          <input value={baseCity} onChange={(e) => setBaseCity(e.target.value)} list="vendor-cities" maxLength={60} className={inputClass} />
          <datalist id="vendor-cities">
            {CITY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-2 text-sm font-medium text-ink-soft">Areas you also serve</p>
          <div className="flex flex-wrap gap-2">
            {suggested.map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={areas.includes(a)}
                onClick={() => toggleArea(a)}
                className={cn(
                  "h-9 rounded-full border px-3.5 text-sm transition-colors",
                  areas.includes(a) ? "border-maroon bg-maroon text-ivory" : "border-sand bg-white text-ink-soft hover:border-maroon/30",
                )}
              >
                {a}
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input value={customArea} onChange={(e) => setCustomArea(e.target.value)} maxLength={60} placeholder="Another city" className={cn(inputClass, "h-10 max-w-xs")} />
            <button
              type="button"
              onClick={() => {
                if (customArea.trim().length >= 2) toggleArea(customArea.trim());
                setCustomArea("");
              }}
              className="h-10 rounded-full border border-sand px-4 text-sm font-medium text-ink hover:border-maroon/30"
            >
              Add
            </button>
          </div>
        </div>
      </FormSection>

      <FormSection title="Links">
        <Field label="Instagram" hint="https://instagram.com/yourbusiness">
          <input type="url" value={instagram} onChange={(e) => setInstagram(e.target.value)} className={inputClass} placeholder="https://instagram.com/" />
        </Field>
        <Field label="Website">
          <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={300} className={inputClass} placeholder="https://" />
        </Field>
      </FormSection>

      <FormSection title="Photos of your work" description={`Up to ${MAX_PHOTOS}. The first one is your cover photo. Only use photos you have the right to share.`}>
        <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
          {photos.map((p, i) => (
            <div key={p.preview} className="group relative aspect-square overflow-hidden rounded-2xl bg-ivory-200 ring-1 ring-sand">
              {/* eslint-disable-next-line @next/next/no-img-element -- local previews and storage URLs */}
              <img src={p.preview} alt={`Photo ${i + 1}`} className="size-full object-cover" />
              {i === 0 && <span className="absolute top-2 left-2 rounded-full bg-ivory/95 px-2 py-0.5 text-xs font-semibold text-ink">Cover</span>}
              <button
                type="button"
                onClick={() => setPhotos((list) => list.filter((_, j) => j !== i))}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-ink/70 text-ivory hover:bg-ink"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-sand-deep bg-white/60 text-sm text-ink-soft hover:border-maroon/40">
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
          {vendor
            ? vendor.status === "approved"
              ? "Your profile is live. Saving changes takes it down until an admin approves the update. Services, prices, and dates don't need review."
              : "Saving sends your profile to an admin for review."
            : "A Milan admin reviews every vendor before they're listed. You can add services, prices, and dates while you wait."}
        </p>
      </div>
      <FormError>{error}</FormError>
      <SubmitButton busy={busy}>{vendor ? "Save and send for review" : "Apply to be listed"}</SubmitButton>
    </form>
  );
}
