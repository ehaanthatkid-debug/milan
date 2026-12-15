"use client";

import Link from "next/link";
import { Minus, Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { serviceFeeCents } from "@/lib/fees";
import { formatCents } from "@/lib/vendors";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string; description: string; price_cents: number; remaining: number };

/** Pick ticket quantities and pay on Stripe's checkout page. Stripe's webhook issues the tickets. */
export function TicketPurchase({ eventId, slug, options, signedIn }: { eventId: string; slug: string; options: Option[]; signedIn: boolean }) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subtotal = options.reduce((sum, o) => sum + o.price_cents * (qty[o.id] ?? 0), 0);
  const fee = serviceFeeCents(subtotal);
  const count = Object.values(qty).reduce((a, b) => a + b, 0);

  function change(o: Option, delta: number) {
    setQty((q) => ({ ...q, [o.id]: Math.max(0, Math.min(Math.min(10, o.remaining), (q[o.id] ?? 0) + delta)) }));
  }

  async function checkout() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/tickets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ eventId, lines: Object.entries(qty).filter(([, n]) => n > 0).map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity })) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't start checkout.");
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start checkout.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {options.map((o) => (
        <div key={o.id} className={cn("flex items-center justify-between gap-3 rounded-2xl border p-3", o.remaining ? "border-sand/80 bg-white" : "border-sand/60 bg-ivory-100 opacity-70")}>
          <div className="min-w-0">
            <p className="font-medium text-ink">{o.name}</p>
            <p className="text-sm text-ink-soft">
              {formatCents(o.price_cents)}
              {o.description && ` · ${o.description}`}
            </p>
            <p className="text-xs text-ink-mute">{o.remaining === 0 ? "Sold out" : o.remaining <= 20 ? `${o.remaining} left` : ""}</p>
          </div>
          {o.remaining > 0 && (
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" aria-label={`Fewer ${o.name}`} onClick={() => change(o, -1)} disabled={!qty[o.id]} className="grid size-9 place-items-center rounded-full border border-sand hover:border-maroon/30 disabled:opacity-40">
                <Minus className="size-4" />
              </button>
              <span className="w-5 text-center font-semibold text-ink" aria-live="polite">
                {qty[o.id] ?? 0}
              </span>
              <button type="button" aria-label={`More ${o.name}`} onClick={() => change(o, 1)} disabled={(qty[o.id] ?? 0) >= Math.min(10, o.remaining)} className="grid size-9 place-items-center rounded-full border border-sand hover:border-maroon/30 disabled:opacity-40">
                <Plus className="size-4" />
              </button>
            </div>
          )}
        </div>
      ))}
      {count > 0 && (
        <dl className="space-y-1 rounded-2xl bg-ivory-100 p-3 text-sm ring-1 ring-sand/70">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Tickets</dt>
            <dd className="text-ink">{formatCents(subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Milan service fee (6%)</dt>
            <dd className="text-ink">{formatCents(fee)}</dd>
          </div>
          <div className="flex justify-between border-t border-sand pt-1 font-semibold">
            <dt className="text-ink">Total</dt>
            <dd className="text-ink">{formatCents(subtotal + fee)}</dd>
          </div>
        </dl>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {signedIn ? (
        <button
          type="button"
          onClick={checkout}
          disabled={busy || count === 0}
          className="inline-flex h-12 w-full items-center justify-center rounded-full bg-maroon px-6 font-semibold text-ivory transition-colors hover:bg-maroon-deep disabled:opacity-50"
        >
          {busy ? "Opening checkout…" : count ? `Check out · ${formatCents(subtotal + fee)}` : "Choose tickets"}
        </button>
      ) : (
        <Link href={`/sign-in?next=/events/${slug}`} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-maroon px-6 font-semibold text-ivory hover:bg-maroon-deep">
          Sign in to buy tickets
        </Link>
      )}
      <p className="flex gap-2 text-xs text-ink-mute">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" /> You pay on Stripe&apos;s secure page; Milan never sees your card. Refunds up to 7 days before the event.
      </p>
    </div>
  );
}
