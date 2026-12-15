"use client";

import { useRouter } from "next/navigation";
import { ImagePlus, Info, LocateFixed } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Category, EventInput, Tradition } from "@/lib/supabase/types";
import { AGE_GROUPS, AGE_GROUP_LABELS, CITY_SUGGESTIONS, EVENT_IMAGE_BUCKET, eventImage, hhmm, type EventListing } from "@/lib/events";
import { LocationPickerMap } from "@/components/map/Map";
import type { LatLng } from "@/components/map/LocationPickerMap";
import { Field, FormError, FormSection, SubmitButton, inputClass, isWebUrl, selectClass, textareaClass } from "@/components/ui/Form";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Values = {
  title: string;
  category_id: string;
  tradition_id: string;
  summary: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  address: string;
  city: string;
  age_group: EventInput["age_group"];
  age_note: string;
  price: string;
  ticket_url: string;
  source_url: string;
  organizer_name: string;
  ticketing: EventInput["ticketing"];
};

function initialValues(event: EventListing | undefined, organizerName: string, categories: Category[]): Values {
  return {
    title: event?.title ?? "",
    category_id: event?.category_id ?? categories[0]?.id ?? "",
    tradition_id: event?.tradition_id ?? "cultural",
    summary: event?.summary ?? "",
    description: event?.description ?? "",
    event_date: event?.event_date ?? "",
    start_time: event ? hhmm(event.start_time) : "",
    end_time: event?.end_time ? hhmm(event.end_time) : "",
    venue_name: event?.venue_name ?? "",
    address: event?.address ?? "",
    city: event?.city ?? "",
    age_group: event?.age_group ?? "all",
    age_note: event?.age_note ?? "",
    price: event ? String(Number(event.price)) : "0",
    ticket_url: event?.ticket_url ?? "",
    source_url: event?.source_url ?? "",
    organizer_name: event?.organizer_name ?? organizerName,
    ticketing: event?.ticketing ?? "listing",
  };
}

function validate(v: Values, hasPhoto: boolean, today: string, isNew: boolean): string | null {
  if (v.title.trim().length < 4) return "Give the event a title (at least 4 characters).";
  if (!v.category_id) return "Pick a category.";
  if (!v.tradition_id) return "Pick a tradition.";
  if (!v.event_date) return "Add the date.";
  if (isNew && v.event_date < today) return "The date is in the past.";
  if (!v.start_time) return "Add a start time.";
  if (v.venue_name.trim().length < 2) return "Add the venue's name.";
  if (v.address.trim().length < 5) return "Add the venue's street address.";
  if (v.city.trim().length < 2) return "Add the city.";
  if (v.organizer_name.trim().length < 2) return "Add the organizer's name.";
  const price = Number(v.price);
  if (!Number.isFinite(price) || price < 0 || price > 10000) return "Enter a price between $0 and $10,000 (0 means free).";
  if (!isWebUrl(v.source_url)) return "Add the official source link: the organizer's own web page or post about this event, starting with https://";
  if (v.ticket_url && !isWebUrl(v.ticket_url)) return "The ticket link should be a full web address starting with https://";
  if (!hasPhoto) return "Add a photo for the event.";
  return null;
}

export function EventForm({
  userId,
  categories,
  traditions,
  organizerName,
  today,
  event,
  editorIsAdmin = false,
  payments,
}: {
  userId: string;
  categories: Category[];
  traditions: Tradition[];
  organizerName: string;
  today: string;
  /** Pass an event to edit it; leave out to submit a new one. */
  event?: EventListing;
  /** Admin edits keep the event's current status instead of sending it back to review. */
  editorIsAdmin?: boolean;
  /** Whether paid checkout is switched on, and whether this organizer can receive payouts. */
  payments: { configured: boolean; ready: boolean };
}) {
  const router = useRouter();
  const isNew = !event;
  const [v, setV] = useState<Values>(() => initialValues(event, organizerName, categories));
  const [pin, setPin] = useState<LatLng | null>(event?.lat != null && event?.lng != null ? { lat: Number(event.lat), lng: Number(event.lng) } : null);
  const [lookup, setLookup] = useState<{ busy: boolean; message: string | null }>({ busy: false, message: null });
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(event && (event.image_path || event.image_url) ? eventImage(event) : null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof Values) => (e: { target: { value: string } }) => setV((prev) => ({ ...prev, [k]: e.target.value }));

  function pickPhoto(file?: File) {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return setError("Use a JPG, PNG, or WebP photo.");
    if (file.size > MAX_PHOTO_BYTES) return setError("That photo is over 5 MB. Try a smaller one.");
    setError(null);
    setPhoto(file);
    setPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  }

  async function findOnMap() {
    const q = [v.venue_name, v.address, v.city].filter((s) => s.trim()).join(", ");
    if (v.address.trim().length < 5) return setLookup({ busy: false, message: "Type the street address first." });
    setLookup({ busy: true, message: null });
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) return setLookup({ busy: false, message: data.error ?? "Couldn't find that address." });
      setPin({ lat: data.lat, lng: data.lng });
      setLookup({ busy: false, message: "Found it. Drag the pin if it's not quite right." });
    } catch {
      setLookup({ busy: false, message: "Address lookup isn't available right now. Tap the map to place the pin." });
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validate(v, !!photo || !!preview, today, isNew);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const supabase = createClient();

    let imagePath = event?.image_path ?? null;
    if (photo) {
      const ext = photo.type === "image/png" ? "png" : photo.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from(EVENT_IMAGE_BUCKET).upload(path, photo, { contentType: photo.type });
      if (uploadError) {
        setBusy(false);
        return setError("The photo didn't upload. Check your connection and try again.");
      }
      imagePath = path;
    }

    const payload: EventInput = {
      title: v.title.trim(),
      category_id: v.category_id,
      tradition_id: v.tradition_id,
      summary: v.summary.trim(),
      description: v.description.trim(),
      event_date: v.event_date,
      start_time: v.start_time,
      end_time: v.end_time || null,
      venue_name: v.venue_name.trim(),
      address: v.address.trim(),
      city: v.city.trim(),
      lat: pin ? Math.round(pin.lat * 1e6) / 1e6 : null,
      lng: pin ? Math.round(pin.lng * 1e6) / 1e6 : null,
      age_group: v.age_group,
      age_note: v.age_note.trim() || null,
      price: Number(v.price),
      ticket_url: v.ticket_url.trim() || null,
      source_url: v.source_url.trim(),
      organizer_name: v.organizer_name.trim(),
      image_path: imagePath,
      ticketing: v.ticketing,
    };

    const { error: saveError } = isNew
      ? await supabase.from("events").insert(payload)
      : await supabase.from("events").update(payload).eq("id", event.id);

    if (saveError) {
      setBusy(false);
      if (photo && imagePath) await supabase.storage.from(EVENT_IMAGE_BUCKET).remove([imagePath]);
      return setError(
        saveError.code === "42501"
          ? "Your account can't submit events yet. Ask to become an organizer first."
          : "That didn't save. Check the details and try again.",
      );
    }
    // Replaced photo: tidy up the old file.
    if (photo && event?.image_path && event.image_path !== imagePath) {
      await supabase.storage.from(EVENT_IMAGE_BUCKET).remove([event.image_path]);
    }
    router.push(editorIsAdmin && !isNew ? `/events/${event.slug}` : `/organizer?saved=${isNew ? "new" : "edit"}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <FormSection title="The basics">
        <Field label="Event title" required className="sm:col-span-2">
          <input value={v.title} onChange={set("title")} maxLength={120} className={inputClass} placeholder="e.g. Navratri Garba Night" />
        </Field>
        <Field label="Category" required>
          <select value={v.category_id} onChange={set("category_id")} className={selectClass}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tradition" required>
          <select value={v.tradition_id} onChange={set("tradition_id")} className={selectClass}>
            {traditions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Who it's for">
          <select value={v.age_group} onChange={set("age_group")} className={selectClass}>
            {AGE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {AGE_GROUP_LABELS[g]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Age guidance" hint="Optional, e.g. Ages 5–12 or 21+ with ID">
          <input value={v.age_note} onChange={set("age_note")} maxLength={60} className={inputClass} />
        </Field>
        <Field label="One-line summary" hint={`${v.summary.length}/200`} className="sm:col-span-2">
          <input value={v.summary} onChange={set("summary")} maxLength={200} className={inputClass} placeholder="What makes it worth going?" />
        </Field>
        <Field label="Description" hint="Leave a blank line between paragraphs." className="sm:col-span-2">
          <textarea value={v.description} onChange={set("description")} maxLength={5000} rows={6} className={textareaClass} />
        </Field>
      </FormSection>

      <FormSection title="When">
        <Field label="Date" required>
          <input type="date" value={v.event_date} min={isNew ? today : undefined} onChange={set("event_date")} className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Starts" required>
            <input type="time" value={v.start_time} onChange={set("start_time")} className={inputClass} />
          </Field>
          <Field label="Ends">
            <input type="time" value={v.end_time} onChange={set("end_time")} className={inputClass} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Where">
        <Field label="Venue name" required>
          <input value={v.venue_name} onChange={set("venue_name")} maxLength={120} className={inputClass} placeholder="e.g. Crossroads Bellevue" />
        </Field>
        <Field label="City" required>
          <input value={v.city} onChange={set("city")} list="city-suggestions" maxLength={60} className={inputClass} />
          <datalist id="city-suggestions">
            {CITY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Street address" required hint="Include the zip code." className="sm:col-span-2">
          <input value={v.address} onChange={set("address")} maxLength={200} className={inputClass} placeholder="15600 NE 8th St, Bellevue, WA 98008" />
        </Field>
        <div className="sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-ink-soft">Map pin <span className="font-normal text-ink-mute">(optional, puts the event on the map)</span></p>
            <button
              type="button"
              onClick={findOnMap}
              disabled={lookup.busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-sand bg-white px-3.5 text-sm font-medium text-ink hover:border-maroon/30 disabled:opacity-60"
            >
              <LocateFixed className="size-4" /> {lookup.busy ? "Looking…" : "Find the address on the map"}
            </button>
          </div>
          <div className="mt-2 h-64 overflow-hidden rounded-2xl ring-1 ring-sand">
            <LocationPickerMap value={pin} onChange={setPin} />
          </div>
          <p className="mt-2 text-xs text-ink-mute">
            {lookup.message ?? (pin ? "Drag the pin to adjust it." : "Tap the map where the venue is, or look up the address.")}
            {pin && (
              <button type="button" onClick={() => setPin(null)} className="ml-2 font-medium text-maroon hover:underline">
                Remove pin
              </button>
            )}
          </p>
        </div>
      </FormSection>

      <FormSection title="Tickets and source">
        <Field label="How do people get tickets?" className="sm:col-span-2">
          <select value={v.ticketing ?? "listing"} onChange={set("ticketing")} className={selectClass}>
            <option value="listing">It&apos;s free, or tickets are sold elsewhere (Milan just lists it)</option>
            <option value="milan" disabled={!payments.configured}>
              Sell tickets through Milan{payments.configured ? "" : " (coming soon)"}
            </option>
          </select>
        </Field>
        {v.ticketing === "milan" && (
          <p className="rounded-xl bg-ivory-100 p-3 text-sm text-ink-soft ring-1 ring-sand/70 sm:col-span-2">
            After you save, add ticket types and prices from your organizer page. Buyers pay your price plus Milan&apos;s 6% fee, and your price goes to your Stripe account.
            {!payments.ready && (
              <>
                {" "}
                <a href="/payouts" className="font-medium text-maroon underline">
                  Set up payouts
                </a>{" "}
                before tickets can go on sale.
              </>
            )}
          </p>
        )}
        <Field label="Lowest ticket price (USD)" hint="Enter 0 if it's free.">
          <input type="number" min={0} max={10000} step="0.01" inputMode="decimal" value={v.price} onChange={set("price")} className={inputClass} />
        </Field>
        <Field label="Ticket or registration link" hint="Optional">
          <input type="url" value={v.ticket_url} onChange={set("ticket_url")} maxLength={500} className={inputClass} placeholder="https://" />
        </Field>
        <Field
          label="Official source link"
          required
          hint="Your own page or post about this event"
          className="sm:col-span-2"
        >
          <input type="url" value={v.source_url} onChange={set("source_url")} maxLength={500} className={inputClass} placeholder="https://" />
        </Field>
        <Field label="Organizer name shown on the listing" required className="sm:col-span-2">
          <input value={v.organizer_name} onChange={set("organizer_name")} maxLength={100} className={inputClass} />
        </Field>
      </FormSection>

      <FormSection title="Photo">
        <div className="sm:col-span-2">
          <label className="group relative flex aspect-[16/9] w-full max-w-xl cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[1.5rem] border-2 border-dashed border-sand-deep bg-white/60 text-center transition-colors hover:border-maroon/40">
            {preview ? (
              // A local preview of the chosen file (a blob: URL), so the image optimizer doesn't apply.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Event photo preview" className="absolute inset-0 size-full object-cover" />
            ) : (
              <span className="flex flex-col items-center gap-2 px-6 text-ink-soft">
                <ImagePlus className="size-8 text-maroon" />
                <span className="font-medium text-ink">Choose a photo</span>
                <span className="text-sm">JPG, PNG, or WebP, up to 5 MB. Wide photos look best.</span>
              </span>
            )}
            {preview && (
              <span className="absolute right-3 bottom-3 rounded-full bg-ivory/95 px-3 py-1.5 text-sm font-medium text-ink shadow-sm">Change photo</span>
            )}
            <input type="file" accept={PHOTO_TYPES.join(",")} className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
          </label>
          <p className="mt-2 text-sm text-ink-mute">Only use photos you have the right to share.</p>
        </div>
      </FormSection>

      <div className="rounded-2xl border border-gold/40 bg-saffron-soft/70 p-4 text-sm leading-relaxed text-maroon-ink">
        <p className="flex gap-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          {isNew
            ? "A Milan admin checks every event against its official source before it goes live. You can see its status on your organizer page."
            : editorIsAdmin
              ? "You're editing as an admin, so the event keeps its current status."
              : event.status === "approved"
                ? "This event is live. Saving changes takes it down until an admin approves the update."
                : "Saving sends the event to an admin for review."}
        </p>
      </div>

      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-3">
        <SubmitButton busy={busy}>{isNew ? "Submit for review" : editorIsAdmin ? "Save changes" : "Save and send for review"}</SubmitButton>
        <button type="button" onClick={() => router.back()} className="h-12 rounded-full px-5 font-medium text-ink-soft hover:bg-ink/5">
          Cancel
        </button>
      </div>
    </form>
  );
}
