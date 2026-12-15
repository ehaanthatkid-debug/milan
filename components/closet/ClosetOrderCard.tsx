import Link from "next/link";
import { ApiButton } from "@/components/payments/ApiButton";
import { CLOSET_STATUS, DEPOSIT_LABEL, type ClosetOrder } from "@/lib/closet";
import { formatCents } from "@/lib/vendors";
import { cn, formatShortDate } from "@/lib/utils";

const TONES = {
  gold: "bg-saffron-soft text-maroon-ink ring-gold/40",
  leaf: "bg-leaf-soft text-leaf ring-leaf/30",
  ink: "bg-ink/[0.06] text-ink-soft ring-ink/15",
  danger: "bg-danger/[0.08] text-danger ring-danger/30",
};

const STEPS = ["paid", "handed_off", "returned", "deposit_released"] as const;

/** A rental or purchase, from the buyer's or the seller's side, with the next step as a button. */
export function ClosetOrderCard({ order, side, slug }: { order: ClosetOrder; side: "buyer" | "seller"; slug?: string }) {
  const s = CLOSET_STATUS[order.status];
  const rental = order.kind === "rental";
  const reached = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  return (
    <article className="rounded-3xl border border-sand/80 bg-white/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-xl text-ink">
          {slug ? (
            <Link href={`/closet/${slug}`} className="hover:text-maroon">
              {order.listing_title}
            </Link>
          ) : (
            order.listing_title
          )}
        </p>
        <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1", TONES[s.tone])}>{s.label}</span>
      </div>
      <p className="mt-1 text-sm text-ink-soft">
        {rental ? `Rental, ${formatShortDate(order.start_date!)} to ${formatShortDate(order.end_date!)}` : "Purchase"} · {order.handoff === "shipping" ? "Shipping" : "Pickup"}
        {side === "seller" && ` · ${order.buyer_name}`} · {formatCents(order.price_cents + order.shipping_cents)}
      </p>
      {side === "seller" && order.shipping_address && <p className="mt-1 text-sm text-ink-soft">Ship to: {order.shipping_address}</p>}
      {rental && order.deposit_cents > 0 && (
        <p className="mt-1 text-sm text-ink-soft">
          Deposit {formatCents(order.deposit_cents)}: {DEPOSIT_LABEL[order.deposit_status]}
        </p>
      )}
      {rental && reached >= 0 && (
        <ol className="mt-4 grid grid-cols-4 gap-1 text-[0.7rem] text-ink-mute" aria-label="Progress">
          {["Paid", "Shipped / picked up", "Returned", "Deposit released"].map((label, i) => (
            <li key={label} className={cn("border-t-2 pt-1.5", i <= reached ? "border-leaf text-leaf" : "border-sand")}>
              {label}
            </li>
          ))}
        </ol>
      )}
      {order.seller_note && <p className="mt-3 rounded-xl bg-danger/[0.05] px-3 py-2 text-sm text-ink-soft ring-1 ring-danger/20">Damage report: {order.seller_note}</p>}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-sand/70 pt-4 empty:hidden">
        {side === "seller" && order.status === "paid" && (
          <ApiButton endpoint={`/api/closet/orders/${order.id}/handoff`} confirm={rental && order.deposit_cents > 0 ? `This places a ${formatCents(order.deposit_cents)} hold on the renter's card. Continue?` : undefined}>
            {order.handoff === "shipping" ? "Mark shipped" : "Mark picked up"}
          </ApiButton>
        )}
        {side === "seller" && order.status === "handed_off" && rental && (
          <>
            <ApiButton endpoint={`/api/closet/orders/${order.id}/return`} confirm="Confirm it came back in good condition? The deposit hold is released.">
              Returned in good condition
            </ApiButton>
            <ApiButton endpoint={`/api/closet/orders/${order.id}/damage`} variant="danger" askReason="Describe the damage. An admin reviews it before any of the deposit is kept.">
              Report damage
            </ApiButton>
          </>
        )}
        {(order.status === "paid" || order.status === "requested") && (
          <ApiButton endpoint={`/api/closet/orders/${order.id}/cancel`} variant="quiet" confirm={order.status === "paid" ? "Cancel this order? The buyer is refunded in full." : "Cancel this checkout?"}>
            Cancel{order.status === "paid" ? " for a full refund" : ""}
          </ApiButton>
        )}
      </div>
    </article>
  );
}
