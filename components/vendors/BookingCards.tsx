"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Mail, Star, X } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/lib/notify-client";
import { serviceFeeCents } from "@/lib/fees";
import { BOOKING_STATUS, QUANTITY_LABEL, formatCents, type Booking } from "@/lib/vendors";
import { cn, formatLongDate, formatTime } from "@/lib/utils";
import { inputClass, textareaClass } from "@/components/ui/Form";
import { ApiButton } from "@/components/payments/ApiButton";

export type Contacts = { customer_name: string; customer_email: string; vendor_name: string; vendor_email: string } | null;

const TONES = {
  gold: "bg-saffron-soft text-maroon-ink ring-gold/40",
  leaf: "bg-leaf-soft text-leaf ring-leaf/30",
  ink: "bg-ink/[0.06] text-ink-soft ring-ink/15",
  danger: "bg-danger/[0.08] text-danger ring-danger/30",
};

export function BookingStatusBadge({ status }: { status: Booking["status"] }) {
  const s = BOOKING_STATUS[status];
  return <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1", TONES[s.tone])}>{s.label}</span>;
}

function useRpc(bookingId: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    const { error } = await fn();
    setBusy(false);
    if (error) setError(error.message);
    else {
      notify({ type: "booking", id: bookingId });
      router.refresh();
    }
    return !error;
  }
  return { busy, error, run };
}

function Details({ booking, children }: { booking: Booking; children?: ReactNode }) {
  const qty = QUANTITY_LABEL[booking.service_unit];
  return (
    <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
      <Item label="Date">
        {formatLongDate(booking.event_date)}
        {booking.start_time ? ` at ${formatTime(booking.start_time.slice(0, 5))}` : ""}
      </Item>
      <Item label="Where">{booking.event_city}</Item>
      {qty && <Item label={qty}>{Number(booking.quantity)}</Item>}
      {booking.guests && <Item label="Guests">{booking.guests}</Item>}
      <Item label="Price">{booking.price_cents ? formatCents(booking.price_cents) : "To be quoted"}</Item>
      {children}
    </dl>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-ink-mute">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

function Note({ who, text }: { who: string; text: string | null }) {
  if (!text) return null;
  return (
    <p className="mt-3 rounded-xl bg-ivory-100 px-3.5 py-2.5 text-sm text-ink-soft ring-1 ring-sand/70">
      <span className="font-medium text-ink">{who}:</span> {text}
    </p>
  );
}

function ContactLine({ name, email }: { name: string; email: string }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
      <Mail className="size-4 text-maroon" /> {name} ·{" "}
      <a href={`mailto:${email}`} className="font-medium text-maroon hover:underline">
        {email}
      </a>
    </p>
  );
}

/** A request on the vendor's dashboard: accept with a price and note, decline with a note, or complete. */
export function VendorBookingCard({ booking, contacts, today }: { booking: Booking; contacts: Contacts; today: string }) {
  const { busy, error, run } = useRpc(booking.id);
  const [mode, setMode] = useState<"idle" | "accept" | "decline">("idle");
  const [note, setNote] = useState("");
  const [price, setPrice] = useState(booking.price_cents ? String(booking.price_cents / 100) : "");
  const [block, setBlock] = useState(true);
  const supabase = createClient();

  async function respond(e: FormEvent) {
    e.preventDefault();
    const accept = mode === "accept";
    const cents = Math.round(Number(price) * 100);
    if (accept && (!Number.isFinite(cents) || cents < 0)) return;
    const ok = await run(() =>
      supabase.rpc("respond_to_booking", { target_booking: booking.id, accept, note: note.trim() || null, final_price_cents: accept ? cents : null, block_date: accept && block }),
    );
    if (ok) setMode("idle");
  }

  return (
    <article className="rounded-3xl border border-sand/80 bg-white/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-xl text-ink">
          {booking.customer_name} · {booking.service_name}
        </p>
        <BookingStatusBadge status={booking.status} />
      </div>
      <Details booking={booking}>
        {booking.event_address && <Item label="Address">{booking.event_address}</Item>}
      </Details>
      <Note who={booking.customer_name} text={booking.customer_note} />
      <Note who="You" text={booking.vendor_note} />
      {contacts && <ContactLine name={contacts.customer_name} email={contacts.customer_email} />}
      {booking.cancel_reason && <Note who="Cancelled" text={booking.cancel_reason} />}

      {booking.status === "requested" && mode === "idle" && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-sand/70 pt-4">
          <button type="button" onClick={() => setMode("accept")} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-leaf px-5 text-sm font-medium text-ivory hover:bg-leaf/90">
            <Check className="size-4" /> Accept
          </button>
          <button type="button" onClick={() => setMode("decline")} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-sand bg-white px-5 text-sm font-medium text-ink hover:border-danger/40 hover:text-danger">
            <X className="size-4" /> Decline
          </button>
        </div>
      )}
      {mode !== "idle" && (
        <form onSubmit={respond} className="mt-4 space-y-3 border-t border-sand/70 pt-4">
          {mode === "accept" && (
            <>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink-soft">Final price (before Milan&apos;s fee)</span>
                <input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={cn(inputClass, "max-w-[12rem]")} required />
                {Number(price) > 0 && (
                  <span className="mt-1 block text-xs text-ink-mute">
                    The customer pays {formatCents(Math.round(Number(price) * 100) + serviceFeeCents(Math.round(Number(price) * 100)))} including Milan&apos;s fee. You receive{" "}
                    {formatCents(Math.round(Number(price) * 100))}.
                  </span>
                )}
              </label>
              <label className="flex items-center gap-2 text-sm text-ink-soft">
                <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} className="size-4 accent-maroon" /> Mark {formatLongDate(booking.event_date)} unavailable for new requests
              </label>
            </>
          )}
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink-soft">{mode === "accept" ? "Note for the customer (optional)" : "Let them know why (optional)"}</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} className={textareaClass} />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={cn("h-10 rounded-full px-5 text-sm font-medium text-ivory disabled:opacity-60", mode === "accept" ? "bg-leaf hover:bg-leaf/90" : "bg-danger hover:bg-danger/90")}>
              {mode === "accept" ? "Accept booking" : "Decline request"}
            </button>
            <button type="button" onClick={() => setMode("idle")} className="h-10 rounded-full px-4 text-sm font-medium text-ink-soft hover:bg-ink/5">
              Back
            </button>
          </div>
        </form>
      )}
      {(booking.status === "accepted" || booking.status === "paid") && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sand/70 pt-4">
          {booking.event_date <= today ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => supabase.rpc("complete_booking", { target_booking: booking.id }))}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-5 text-sm font-medium text-ivory hover:bg-maroon-ink disabled:opacity-60"
            >
              <Check className="size-4" /> Mark completed
            </button>
          ) : (
            <span className="text-sm text-ink-mute">You can mark it completed on or after the event day.</span>
          )}
          {booking.status === "accepted" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const reason = window.prompt("Cancel this booking? Add a reason for the customer (optional).");
                if (reason !== null) run(() => supabase.rpc("cancel_booking", { target_booking: booking.id, reason }));
              }}
              className="h-10 rounded-full px-4 text-sm font-medium text-ink-soft hover:bg-danger/[0.08] hover:text-danger"
            >
              Cancel booking
            </button>
          )}
          {booking.status === "paid" && (
            <ApiButton
              endpoint={`/api/bookings/${booking.id}/cancel`}
              variant="quiet"
              className="h-10"
              askReason="Cancel this paid booking? The customer gets a full refund and the money comes back out of your Stripe balance. Add a reason (optional)."
            >
              Cancel and refund
            </ApiButton>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </article>
  );
}

/** A booking from the customer's side: cancel, pay (once payments are set up), and review when completed. */
export function CustomerBookingCard({
  booking,
  vendorSlug,
  contacts,
  reviewed,
  payment,
}: {
  booking: Booking;
  vendorSlug: string | null;
  contacts: Contacts;
  reviewed: boolean;
  payment?: ReactNode;
}) {
  const { busy, error, run } = useRpc(booking.id);
  const supabase = createClient();
  return (
    <article className="rounded-3xl border border-sand/80 bg-white/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-xl text-ink">
          {vendorSlug ? (
            <Link href={`/vendors/${vendorSlug}`} className="hover:text-maroon">
              {contacts?.vendor_name ?? "Vendor"}
            </Link>
          ) : (
            (contacts?.vendor_name ?? "Vendor")
          )}{" "}
          · {booking.service_name}
        </p>
        <BookingStatusBadge status={booking.status} />
      </div>
      <Details booking={booking} />
      <Note who="You" text={booking.customer_note} />
      <Note who="Vendor" text={booking.vendor_note} />
      {contacts && <ContactLine name={contacts.vendor_name} email={contacts.vendor_email} />}
      {booking.cancel_reason && <Note who="Cancelled" text={booking.cancel_reason} />}
      {payment}
      {(booking.status === "requested" || booking.status === "accepted") && (
        <div className="mt-4 border-t border-sand/70 pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const reason = window.prompt("Cancel this request? Add a reason for the vendor (optional).");
              if (reason !== null) run(() => supabase.rpc("cancel_booking", { target_booking: booking.id, reason }));
            }}
            className="h-10 rounded-full px-4 text-sm font-medium text-ink-soft hover:bg-danger/[0.08] hover:text-danger"
          >
            {booking.status === "requested" ? "Cancel request" : "Cancel booking"}
          </button>
        </div>
      )}
      {booking.status === "completed" && !reviewed && <ReviewForm booking={booking} />}
      {booking.status === "completed" && reviewed && <p className="mt-4 border-t border-sand/70 pt-4 text-sm text-leaf">Thanks for your review.</p>}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </article>
  );
}

function ReviewForm({ booking }: { booking: Booking }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rating) return setError("Pick a star rating.");
    setBusy(true);
    const { error } = await createClient().from("reviews").insert({ booking_id: booking.id, vendor_id: booking.vendor_id, rating, body: body.trim() });
    setBusy(false);
    if (error) return setError("That didn't save. Try again.");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t border-sand/70 pt-4">
      <p className="font-medium text-ink">How did it go?</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} className="p-0.5">
            <Star className={cn("size-7", n <= rating ? "fill-gold text-gold" : "text-sand-deep")} />
          </button>
        ))}
      </div>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={3} className={textareaClass} placeholder="What should other families know? (optional)" />
      {error && <p className="text-sm text-danger">{error}</p>}
      <button type="submit" disabled={busy} className="h-10 rounded-full bg-maroon px-5 text-sm font-medium text-ivory hover:bg-maroon-deep disabled:opacity-60">
        Post review
      </button>
    </form>
  );
}
