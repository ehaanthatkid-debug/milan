"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Info } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/lib/notify-client";
import { CITY_SUGGESTIONS } from "@/lib/events";
import { QUANTITY_LABEL, UNIT_LABEL, formatCents, type VendorService } from "@/lib/vendors";
import { Field, FormError, SubmitButton, inputClass, selectClass, textareaClass } from "@/components/ui/Form";
import { AvailabilityCalendar } from "./AvailabilityCalendar";

/** Sends one booking request with one note. The vendor answers on their dashboard; there's no chat. */
export function BookingRequestForm({
  vendorId,
  vendorName,
  services,
  blocked,
  today,
  signedIn,
  returnTo,
  feeRate,
}: {
  vendorId: string;
  vendorName: string;
  services: VendorService[];
  blocked: string[];
  today: string;
  signedIn: boolean;
  returnTo: string;
  feeRate: number;
}) {
  const router = useRouter();
  const blockedSet = useMemo(() => new Set(blocked), [blocked]);
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [guests, setGuests] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const service = services.find((s) => s.id === serviceId);
  const qtyLabel = service ? QUANTITY_LABEL[service.unit] : null;
  const estimate = service ? Math.round(service.price_cents * (service.unit === "event" ? 1 : Math.max(Number(quantity) || 0, 0))) : null;

  if (!signedIn) {
    return (
      <div className="rounded-2xl bg-ivory-100 p-5 text-center ring-1 ring-sand/70">
        <p className="font-medium text-ink">Sign in to send a booking request</p>
        <p className="mt-1 text-sm text-ink-soft">It&apos;s free. {vendorName} answers on Milan.</p>
        <Link href={`/sign-in?next=${encodeURIComponent(returnTo)}`} className="mt-4 inline-flex h-11 items-center rounded-full bg-maroon px-6 font-medium text-ivory hover:bg-maroon-deep">
          Sign in
        </Link>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="rounded-2xl bg-leaf-soft p-5 text-leaf ring-1 ring-leaf/30">
        <p className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="size-5" /> Request sent
        </p>
        <p className="mt-1 text-sm">
          {vendorName} will accept or decline on Milan. We&apos;ll email you when they answer, and you can follow it under{" "}
          <Link href="/profile#bookings" className="font-medium underline">
            Your bookings
          </Link>
          .
        </p>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!date) return setError("Pick a date on the calendar.");
    if (blockedSet.has(date)) return setError("The vendor isn't available that day. Pick another date.");
    if (city.trim().length < 2) return setError("Add the city where the event is.");
    if (qtyLabel && !(Number(quantity) > 0)) return setError(`Enter the number of ${qtyLabel.toLowerCase()}.`);
    setBusy(true);
    setError(null);
    const { data: created, error } = await createClient()
      .from("bookings")
      .insert({
        vendor_id: vendorId,
        service_id: serviceId || null,
        event_date: date,
        start_time: time || null,
        quantity: qtyLabel ? Number(quantity) : 1,
        guests: guests ? Number(guests) : null,
        event_city: city.trim(),
        event_address: address.trim() || null,
        customer_note: note.trim(),
      })
      .select("id")
      .single();
    setBusy(false);
    if (created) notify({ type: "booking", id: created.id });
    if (error) return setError(/available|passed|own business/.test(error.message) ? error.message : "That didn't send. Check the details and try again.");
    setSent(true);
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Service">
        <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={selectClass}>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}: {formatCents(s.price_cents)} {UNIT_LABEL[s.unit]}
            </option>
          ))}
          <option value="">Something else (the vendor will quote)</option>
        </select>
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink-soft">
          Date <span className="text-maroon">*</span> {date && <span className="font-normal text-ink">{new Date(date + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>}
        </p>
        <AvailabilityCalendar blocked={blockedSet} today={today} mode="pick" selected={date} onSelect={setDate} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start time">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
        </Field>
        {qtyLabel ? (
          <Field label={qtyLabel} required>
            <input type="number" min={1} max={10000} value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputClass} />
          </Field>
        ) : (
          <Field label="Guests">
            <input type="number" min={1} max={5000} value={guests} onChange={(e) => setGuests(e.target.value)} className={inputClass} />
          </Field>
        )}
      </div>
      <Field label="City" required>
        <input value={city} onChange={(e) => setCity(e.target.value)} list="booking-cities" maxLength={60} className={inputClass} />
        <datalist id="booking-cities">
          {CITY_SUGGESTIONS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <Field label="Event address" hint="Only the vendor sees this">
        <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} className={inputClass} />
      </Field>
      <Field label="Note for the vendor" hint={`${note.length}/1000`}>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} className={textareaClass} placeholder="What's the occasion? Anything they should know?" />
      </Field>
      {estimate !== null && (
        <div className="rounded-2xl bg-ivory-100 p-4 text-sm ring-1 ring-sand/70">
          <div className="flex justify-between">
            <span className="text-ink-soft">Estimated price</span>
            <span className="font-semibold text-ink">{formatCents(estimate)}</span>
          </div>
          <p className="mt-2 flex gap-2 text-xs text-ink-mute">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            The vendor confirms the final price when they accept. You pay only after that, plus Milan&apos;s {Math.round(feeRate * 100)}% service fee.
          </p>
        </div>
      )}
      <p className="text-xs leading-relaxed text-ink-mute">
        Milan has no chat. If the vendor accepts, you&apos;ll each see the other&apos;s name and email so you can confirm the details.
      </p>
      <FormError>{error}</FormError>
      <SubmitButton busy={busy} busyLabel="Sending…" className="w-full">
        Send booking request
      </SubmitButton>
    </form>
  );
}
