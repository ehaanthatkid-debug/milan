import { HttpError, handle } from "@/lib/api";
import { onboardingLink, siteUrl } from "@/lib/payments";
import { getViewer } from "@/lib/queries";

/** Sends the person to Stripe to set up (or finish setting up) where their money goes. */
export async function POST(request: Request) {
  return handle(async () => {
    const viewer = await getViewer();
    if (!viewer) throw new HttpError(401, "Sign in first.");
    return { url: await onboardingLink(viewer, siteUrl(request)) };
  });
}
