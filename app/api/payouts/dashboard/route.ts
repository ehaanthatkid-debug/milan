import { HttpError, handle } from "@/lib/api";
import { payoutAccount } from "@/lib/payments";
import { getViewer } from "@/lib/queries";
import { getStripe } from "@/lib/stripe";

/** A one-time link to the person's Stripe Express dashboard, where they see payouts. */
export async function POST() {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    const account = await payoutAccount(viewer.id);
    if (!account?.details_submitted) throw new HttpError(400, "Finish setting up payouts first.");
    const link = await getStripe().accounts.createLoginLink(account.stripe_account_id);
    return { url: link.url };
  });
}
