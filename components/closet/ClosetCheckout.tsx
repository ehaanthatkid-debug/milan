"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { AvailabilityCalendar } from "@/components/vendors/AvailabilityCalendar";
import { Field, inputClass, selectClass } from "@/components/ui/Form";
import { addDays } from "@/lib/events";
import { serviceFeeCents } from "@/lib/fees";
import { canBuy, canRent, type ClosetListing } from "@/lib/closet";
import { formatCents } from "@/lib/vendors";
import { cn, formatLongDate } from "@/lib/utils";

/** Pick rent or buy, dates, and pickup or shipping, then pay on Stripe's checkout page. */
export function ClosetCheckout({
  listing,
  booked,
  today,
  signedIn,
  ready,
}: {
  listing: ClosetListing;
  booked: { start_date: string; end_date: string }[];
  today: string;
  signedIn: boolean;
  ready: boolean;
}) {
  const rentable = canRent(listing);
  const buyable = canBuy(listing);
  const [kind, setKind] = useState<"rental" | "purchase">(rentable ? "rental" : "purchase");
  const [handoff, setHandoff] = useState<"pickup" | "shipping">(listing.allows_pickup ? "pickup" : "shipping");
  const [start, setStart] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const days = listing.rental_days ?? 1;
  const earliest = addDays(today, handoff === "shipping" ? 4 : 1);
  // A day can start a rental only if every day of the rental is free.
  const unavailableStarts = useMemo(() => {
    const taken = new Set<string>();
    for (const b of booked) for (let d = b.start_date; d <= b.end_date; d = addDays(d, 1)) taken.add(d);
    const out = new Set<string>();
    for (let d = earliest; d <= addDays(earliest, 400); d = addDays(d, 1)) {
      for (let i = 0; i < days; i++) if (taken.has(addDays(d, i))) out.add(d);
    }
    return out;
  }, [booked, earliest, days]);

  const price = kind === "rental" ? (listing.rent_price_cents ?? 0) : (listing.sale_price_cents ?? 0);
  const ship = handoff === "shipping" ? listing.shipping_cents : 0;
  const fee = serviceFeeCents(price + ship);

  async function checkout() {
    if (kind === "rental" && !start) return setError("Pick a start date.");
    if (handoff === "shipping" && address.trim().length < 10) return setError("Add the full shipping address.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/closet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ listingId: listing.id, kind, startDate: start, handoff, shippingAddress: address }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't start checkout.");
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start checkout.");
      setBusy(false);
    }
  }

  if (!rentable && !buyable) return <p className="text-sm text-ink-soft">This outfit has been sold.</p>;

  return (
    <div className="space-y-4">
      {rentable && buyable && (
        <div className="grid grid-cols-2 gap-1 rounded-full border border-sand bg-white p-1" role="radiogroup" aria-label="Rent or buy">
          {(["rental", "purchase"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cn("h-9 rounded-full text-sm font-medium", kind === k ? "bg-ink text-ivory" : "text-ink-soft")}>
              {k === "rental" ? "Rent" : "Buy"}
            </button>
          ))}
        </div>
      )}
      {listing.allows_pickup && listing.allows_shipping && (
        <Field label="Pickup or shipping">
          <select
            value={handoff}
            onChange={(e) => {
              setHandoff(e.target.value as "pickup" | "shipping");
              setStart("");
            }}
            className={selectClass}
          >
            <option value="pickup">Pick up in {listing.city}</option>
            <option value="shipping">Ship it to me (+{formatCents(listing.shipping_cents)})</option>
          </select>
        </Field>
      )}
      {kind === "rental" && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink-soft">
            Start date <span className="text-maroon">*</span>{" "}
            {start && (
              <span className="font-normal text-ink">
                {formatLongDate(start)} to {formatLongDate(addDays(start, days - 1))}
              </span>
            )}
          </p>
          <AvailabilityCalendar blocked={unavailableStarts} today={earliest} mode="pick" selected={start} onSelect={setStart} />
        </div>
      )}
      {handoff === "shipping" && (
        <Field label="Shipping address" hint="Only the owner sees this">
          <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} className={inputClass} />
        </Field>
      )}
      <dl className="space-y-1 rounded-2xl bg-ivory-100 p-3 text-sm ring-1 ring-sand/70">
        <div className="flex justify-between">
          <dt className="text-ink-soft">{kind === "rental" ? `Rental, ${days} ${days === 1 ? "day" : "days"}` : "Price"}</dt>
          <dd className="text-ink">{formatCents(price)}</dd>
        </div>
        {ship > 0 && (
          <div className="flex justify-between">
            <dt className="text-ink-soft">Shipping</dt>
            <dd className="text-ink">{formatCents(ship)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-ink-soft">Milan service fee (6%)</dt>
          <dd className="text-ink">{formatCents(fee)}</dd>
        </div>
        <div className="flex justify-between border-t border-sand pt-1 font-semibold">
          <dt className="text-ink">Total today</dt>
          <dd className="text-ink">{formatCents(price + ship + fee)}</dd>
        </div>
        {kind === "rental" && listing.deposit_cents > 0 && (
          <p className="pt-1 text-xs text-ink-mute">
            Plus a {formatCents(listing.deposit_cents)} refundable deposit: a hold on your card when you get the outfit, released when it&apos;s returned. You&apos;re not charged unless it comes back damaged.
          </p>
        )}
      </dl>
      {error && <p className="text-sm text-danger">{error}</p>}
      {!signedIn ? (
        <Link href={`/sign-in?next=/closet/${listing.slug}`} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-maroon font-semibold text-ivory hover:bg-maroon-deep">
          Sign in to {kind === "rental" ? "rent" : "buy"}
        </Link>
      ) : !ready ? (
        <p className="text-sm text-ink-soft">Checkout opens once the owner finishes payout setup.</p>
      ) : (
        <button type="button" onClick={checkout} disabled={busy} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-maroon font-semibold text-ivory hover:bg-maroon-deep disabled:opacity-60">
          {busy ? "Opening checkout…" : `${kind === "rental" ? "Rent" : "Buy"} · ${formatCents(price + ship + fee)}`}
        </button>
      )}
      <p className="flex gap-2 text-xs text-ink-mute">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" /> You pay on Stripe&apos;s secure page; Milan never sees your card. Cancel for a full refund until the outfit is handed over.
      </p>
    </div>
  );
}
