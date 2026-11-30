"use client";

import { useRouter } from "next/navigation";
import { ImagePlus, Info } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Category, EventInput } from "@/lib/supabase/types";
import { AGE_GROUPS, AGE_GROUP_LABELS, CITY_SUGGESTIONS, EVENT_IMAGE_BUCKET, eventImage, hhmm, type EventListing } from "@/lib/events";
import { cn } from "@/lib/utils";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

const field =
  "w-full rounded-xl border border-sand-deep/70 bg-white px-3.5 text-ink placeholder:text-ink-mute focus:ring-2 focus:ring-maroon/25 focus:outline-none";

type Values = {
  title: string;
  category_id: string;
  summary: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  address: string;
  city: string;
  age_group: EventInput["age_group"];
  price: string;
  ticket_url: string;
  organizer_name: string;
};

function initialValues(event: EventListing | undefined, organizerName: string, categories: Category[]): Values {
  return {
    title: event?.title ?? "",
    category_id: event?.category_id ?? categories[0]?.id ?? "",
    summary: event?.summary ?? "",
    description: event?.description ?? "",
    event_date: event?.event_date ?? "",
    start_time: event ? hhmm(event.start_time) : "",
    end_time: event?.end_time ? hhmm(event.end_time) : "",
    venue_name: event?.venue_name ?? "",
    address: event?.address ?? "",
    city: event?.city ?? "",
    age_group: event?.age_group ?? "all",
    price: event ? String(Number(event.price)) : "0",
    ticket_url: event?.ticket_url ?? "",
    organizer_name: event?.organizer_name ?? organizerName,
  };
}

function validate(v: Values, hasPhoto: boolean, today: string, isNew: boolean): string | null {
  if (v.title.trim().length < 4) return "Give the event a title (at least 4 characters).";
  if (!v.category_id) return "Pick a category.";
  if (!v.event_date) return "Add the date.";
  if (isNew && v.event_date < today) return "The date is in the past.";
  if (!v.start_time) return "Add a start time.";
  if (v.venue_name.trim().length < 2) return "Add the venue's name.";
  if (v.address.trim().length < 5) return "Add the venue's street address.";
  if (v.city.trim().length < 2) return "Add the city.";
  if (v.organizer_name.trim().length < 2) return "Add the organizer's name.";
  const price = Number(v.price);
  if (!Number.isFinite(price) || price < 0 || price > 10000) return "Enter a price between $0 and $10,000 (0 means free).";
  if (v.ticket_url && !/^https?:\/\/\S+\.\S+/i.test(v.ticket_url.trim())) return "The ticket link should be a full web address starting with https://";
  if (!hasPhoto) return "Add a photo for the event.";
  return null;
}

export function EventForm({
  userId,
  categories,
  organizerName,
  today,
  event,
  editorIsAdmin = false,
}: {
  userId: string;
  categories: Category[];
  organizerName: string;
  today: string;
  /** Pass an event to edit it; leave out to submit a new one. */
  event?: EventListing;
  /** Admin edits keep the event's current status instead of sending it back to review. */
  editorIsAdmin?: boolean;
}) {
  const router = useRouter();
  const isNew = !event;
  const [v, setV] = useState<Values>(() => initialValues(event, organizerName, categories));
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
      summary: v.summary.trim(),
      description: v.description.trim(),
      event_date: v.event_date,
      start_time: v.start_time,
      end_time: v.end_time || null,
      venue_name: v.venue_name.trim(),
      address: v.address.trim(),
      city: v.city.trim(),
      age_group: v.age_group,
      price: Number(v.price),
      ticket_url: v.ticket_url.trim() || null,
      organizer_name: v.organizer_name.trim(),
      image_path: imagePath,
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
      <Section title="The basics">
        <Field label="Event title" required className="sm:col-span-2">
          <input value={v.title} onChange={set("title")} maxLength={120} className={cn(field, "h-12")} placeholder="e.g. Navratri Garba Night" />
        </Field>
        <Field label="Category" required>
          <select value={v.category_id} onChange={set("category_id")} className={cn(field, "h-12 cursor-pointer")}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Who it's for">
          <select value={v.age_group} onChange={set("age_group")} className={cn(field, "h-12 cursor-pointer")}>
            {AGE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {AGE_GROUP_LABELS[g]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="One-line summary" hint={`${v.summary.length}/200`} className="sm:col-span-2">
          <input value={v.summary} onChange={set("summary")} maxLength={200} className={cn(field, "h-12")} placeholder="What makes it worth going?" />
        </Field>
        <Field label="Description" hint="Leave a blank line between paragraphs." className="sm:col-span-2">
          <textarea value={v.description} onChange={set("description")} maxLength={5000} rows={6} className={cn(field, "py-3")} />
        </Field>
      </Section>

      <Section title="When">
        <Field label="Date" required>
          <input type="date" value={v.event_date} min={isNew ? today : undefined} onChange={set("event_date")} className={cn(field, "h-12")} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Starts" required>
            <input type="time" value={v.start_time} onChange={set("start_time")} className={cn(field, "h-12")} />
          </Field>
          <Field label="Ends">
            <input type="time" value={v.end_time} onChange={set("end_time")} className={cn(field, "h-12")} />
          </Field>
        </div>
      </Section>

      <Section title="Where">
        <Field label="Venue name" required>
          <input value={v.venue_name} onChange={set("venue_name")} maxLength={120} className={cn(field, "h-12")} placeholder="e.g. Crossroads Bellevue" />
        </Field>
        <Field label="City" required>
          <input value={v.city} onChange={set("city")} list="city-suggestions" maxLength={60} className={cn(field, "h-12")} />
          <datalist id="city-suggestions">
            {CITY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Street address" required hint="Used for the map link, so include the zip code." className="sm:col-span-2">
          <input value={v.address} onChange={set("address")} maxLength={200} className={cn(field, "h-12")} placeholder="15600 NE 8th St, Bellevue, WA 98008" />
        </Field>
      </Section>

      <Section title="Tickets">
        <Field label="Lowest ticket price (USD)" hint="Enter 0 if it's free.">
          <input type="number" min={0} max={10000} step="0.01" inputMode="decimal" value={v.price} onChange={set("price")} className={cn(field, "h-12")} />
        </Field>
        <Field label="Ticket or registration link" hint="Optional. Where people buy tickets or register.">
          <input type="url" value={v.ticket_url} onChange={set("ticket_url")} maxLength={500} className={cn(field, "h-12")} placeholder="https://" />
        </Field>
        <Field label="Organizer name shown on the listing" required className="sm:col-span-2">
          <input value={v.organizer_name} onChange={set("organizer_name")} maxLength={100} className={cn(field, "h-12")} />
        </Field>
      </Section>

      <Section title="Photo">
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
              <span className="absolute right-3 bottom-3 rounded-full bg-ivory/95 px-3 py-1.5 text-sm font-medium text-ink shadow-sm">
                Change photo
              </span>
            )}
            <input
              type="file"
              accept={PHOTO_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => pickPhoto(e.target.files?.[0])}
            />
          </label>
          <p className="mt-2 text-sm text-ink-mute">Only use photos you have the right to share.</p>
        </div>
      </Section>

      <div className="rounded-2xl border border-gold/40 bg-saffron-soft/70 p-4 text-sm leading-relaxed text-maroon-ink">
        <p className="flex gap-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          {isNew
            ? "A Milan admin reviews every event before it goes live. You can see its status on your organizer page."
            : editorIsAdmin
              ? "You're editing as an admin, so the event keeps its current status."
              : event.status === "approved"
              ? "This event is live. Saving changes takes it down until an admin approves the update."
              : "Saving sends the event to an admin for review."}
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={busy}
          className="h-12 rounded-full bg-maroon px-8 font-semibold text-ivory transition-colors hover:bg-maroon-deep disabled:opacity-60"
        >
          {busy ? "Saving…" : isNew ? "Submit for review" : editorIsAdmin ? "Save changes" : "Save and send for review"}
        </button>
        <button type="button" onClick={() => router.back()} className="h-12 rounded-full px-5 font-medium text-ink-soft hover:bg-ink/5">
          Cancel
        </button>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-[1.75rem] border border-sand/80 bg-white/70 p-5 sm:p-7">
      <legend className="font-display px-1 text-2xl text-ink">{title}</legend>
      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function Field({
  label,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-medium text-ink-soft">
        <span>
          {label}
          {required && <span className="text-maroon"> *</span>}
        </span>
        {hint && <span className="text-xs font-normal text-ink-mute">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
