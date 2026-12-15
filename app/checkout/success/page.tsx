import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { AutoRefresh } from "@/components/payments/AutoRefresh";
import { ButtonLink } from "@/components/ui/Button";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCents } from "@/lib/vendors";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

/** Where Stripe Checkout sends people back. The webhook, not this page, marks the order paid. */
export default async function CheckoutSuccess({ searchParams }: PageProps<"/checkout/success">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/profile");
  const sessionId = (await searchParams).session_id;
  const db = createAdminClient();
  const { data: order } =
    typeof sessionId === "string"
      ? await db.from("orders").select("*").eq("stripe_checkout_session_id", sessionId).eq("buyer_id", viewer.id).maybeSingle()
      : { data: null };
  if (!order) redirect("/profile");

  const where = order.kind === "ticket" ? { href: "/profile#tickets", label: "See your tickets" } : order.kind === "booking" ? { href: "/profile#bookings", label: "See your booking" } : { href: "/profile#rentals", label: "See your order" };

  return (
    <section className="mx-auto max-w-xl px-4 pt-10 text-center sm:px-6 lg:pt-16">
      {order.status === "pending" || order.status === "expired" ? (
        <>
          <Loader2 className="mx-auto size-10 animate-spin text-maroon" />
          <h1 className="font-display mt-5 text-4xl text-ink">Confirming your payment…</h1>
          <p className="mt-3 text-ink-soft">This usually takes a few seconds. Don&apos;t pay again.</p>
          <AutoRefresh />
        </>
      ) : order.status === "paid" ? (
        <>
          <CheckCircle2 className="mx-auto size-12 text-leaf" />
          <h1 className="font-display mt-5 text-4xl text-ink">You&apos;re all set</h1>
          <p className="mt-3 text-ink-soft">{order.description}</p>
          <p className="mt-2 text-sm text-ink-mute">
            Paid {formatCents(order.total_cents)} ({formatCents(order.subtotal_cents)} + {formatCents(order.fee_cents)} Milan service fee). A receipt is on its way to your email.
          </p>
          <ButtonLink href={where.href} className="mt-8">
            {where.label}
          </ButtonLink>
        </>
      ) : (
        <>
          <RotateCcw className="mx-auto size-10 text-ink-mute" />
          <h1 className="font-display mt-5 text-4xl text-ink">Your payment was refunded</h1>
          <p className="mt-3 text-ink-soft">We couldn&apos;t complete this order, so we refunded it in full. It can take 5–10 days to show on your card.</p>
          <Link href="/profile" className="mt-8 inline-block font-medium text-maroon underline">
            Go to your profile
          </Link>
        </>
      )}
    </section>
  );
}
