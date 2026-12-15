import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BadgeCheck, Clock3, Landmark, ShieldCheck } from "lucide-react";
import { ApiButton } from "@/components/payments/ApiButton";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { SERVICE_FEE_RATE } from "@/lib/fees";
import { payoutAccount, syncPayoutAccount } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { paymentsConfigured } from "@/lib/stripe";

export const metadata: Metadata = { title: "Payouts", robots: { index: false } };

export default async function PayoutsPage({ searchParams }: PageProps<"/payouts">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/payouts");
  const sp = await searchParams;
  const configured = paymentsConfigured();
  let account = configured ? await payoutAccount(viewer.id) : null;
  // Coming back from Stripe: refresh the status right away instead of waiting for the webhook.
  if (account && !account.charges_enabled && (sp.return || sp.refresh)) {
    await syncPayoutAccount(account.stripe_account_id).catch(() => null);
    account = await payoutAccount(viewer.id);
  }
  const ready = !!account?.charges_enabled;
  const fee = Math.round(SERVICE_FEE_RATE * 100);

  return (
    <section className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 lg:pt-12">
      <Eyebrow>Payouts</Eyebrow>
      <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">Get paid through Milan</h1>
      <p className="mt-4 text-lg text-ink-soft">
        Organizers selling tickets, vendors taking paid bookings, and Festive Closet sellers get paid through Stripe. Buyers pay your price plus Milan&apos;s {fee}%
        service fee; your full price goes to your account.
      </p>

      <div className="mt-8 rounded-[1.75rem] border border-sand/80 bg-white/80 p-6 shadow-card">
        {!configured ? (
          <div className="flex gap-3">
            <Clock3 className="mt-0.5 size-5 shrink-0 text-gold-deep" />
            <div>
              <p className="font-semibold text-ink">Payments aren&apos;t switched on yet</p>
              <p className="mt-1 text-sm text-ink-soft">Milan is still being set up. You can list events, services, and outfits now; paid checkout opens soon.</p>
            </div>
          </div>
        ) : ready ? (
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-3">
              <BadgeCheck className="mt-0.5 size-6 shrink-0 text-leaf" />
              <div>
                <p className="font-semibold text-ink">You&apos;re ready to get paid</p>
                <p className="mt-1 text-sm text-ink-soft">{account?.payouts_enabled ? "Payouts go to your bank on Stripe's schedule." : "Stripe is still verifying your bank details."}</p>
              </div>
            </div>
            <ApiButton endpoint="/api/payouts/dashboard" variant="outline">
              Open your Stripe dashboard
            </ApiButton>
          </div>
        ) : (
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-3">
              <Landmark className="mt-0.5 size-6 shrink-0 text-maroon" />
              <div>
                <p className="font-semibold text-ink">{account ? "Finish setting up payouts" : "Set up payouts"}</p>
                <p className="mt-1 text-sm text-ink-soft">Stripe asks for your details and bank account. It takes about five minutes.</p>
              </div>
            </div>
            <ApiButton endpoint="/api/payouts/onboard">{account ? "Continue with Stripe" : "Set up with Stripe"}</ApiButton>
          </div>
        )}
      </div>
      <p className="mt-4 flex gap-2 text-sm text-ink-mute">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" /> Stripe handles bank details and card numbers. Milan never sees or stores them.
      </p>
    </section>
  );
}
