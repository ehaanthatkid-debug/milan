import { CheckCircle2, CreditCard, RotateCcw } from "lucide-react";
import { ApiButton } from "@/components/payments/ApiButton";
import { serviceFeeCents } from "@/lib/fees";
import type { Tables } from "@/lib/supabase/database.types";
import { formatCents, type Booking } from "@/lib/vendors";
import { formatShortDate } from "@/lib/utils";

/** The payment part of a customer's booking card: pay, see that it's paid, or cancel for a refund. */
export function BookingPayment({
  booking,
  order,
  paymentsOn,
  vendorReady,
  canSelfCancel,
}: {
  booking: Booking;
  order: Tables<"orders"> | null;
  paymentsOn: boolean;
  vendorReady: boolean;
  canSelfCancel: boolean;
}) {
  if (booking.status === "accepted" && booking.price_cents >= 100) {
    const fee = serviceFeeCents(booking.price_cents);
    return (
      <div className="mt-4 flex flex-col gap-2 rounded-2xl bg-ivory-100 p-4 ring-1 ring-sand/70 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-soft">
          <span className="font-semibold text-ink">{formatCents(booking.price_cents + fee)}</span> total: {formatCents(booking.price_cents)} + {formatCents(fee)} Milan service fee
        </p>
        {paymentsOn && vendorReady ? (
          <ApiButton endpoint="/api/checkout/booking" body={{ bookingId: booking.id }}>
            <CreditCard className="size-4" /> Pay to confirm
          </ApiButton>
        ) : (
          <span className="text-sm text-ink-mute">{paymentsOn ? "Payment opens once the vendor finishes payout setup." : "Online payment isn't switched on yet."}</span>
        )}
      </div>
    );
  }
  if (booking.status === "paid" && order) {
    return (
      <div className="mt-4 flex flex-col gap-2 rounded-2xl bg-leaf-soft p-4 text-sm text-leaf ring-1 ring-leaf/30 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2">
          <CheckCircle2 className="size-4" /> Paid {formatCents(order.total_cents)}
          {order.paid_at ? ` on ${formatShortDate(order.paid_at.slice(0, 10))}` : ""}
        </p>
        {canSelfCancel ? (
          <ApiButton endpoint={`/api/bookings/${booking.id}/cancel`} variant="danger" askReason="Cancel this booking for a full refund? Add a note for the vendor (optional).">
            Cancel for a full refund
          </ApiButton>
        ) : (
          <span className="text-ink-soft">Within 7 days of the event, cancellations go through the vendor.</span>
        )}
      </div>
    );
  }
  if (booking.status === "refunded" && order) {
    return (
      <p className="mt-4 flex items-center gap-2 rounded-2xl bg-ivory-100 p-4 text-sm text-ink-soft ring-1 ring-sand/70">
        <RotateCcw className="size-4" /> Refunded {formatCents(order.refunded_cents)}. It can take 5–10 days to show on your card.
      </p>
    );
  }
  return null;
}
