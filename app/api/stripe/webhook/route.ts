import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { closetHooks } from "@/lib/closet-payments";
import { notifyPaid, notifyRefunded } from "@/lib/notify";
import { handleStripeEvent } from "@/lib/payments";
import { getStripe } from "@/lib/stripe";

/**
 * Stripe calls this for every payment event. It's the only place orders become
 * paid or refunded. Each event's signature is checked against STRIPE_WEBHOOK_SECRET.
 */
export async function POST(request: Request) {
  // One secret per Stripe webhook endpoint (your account, and connected accounts), separated by commas.
  const secrets = (process.env.STRIPE_WEBHOOK_SECRET ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!secrets.length) return NextResponse.json({ error: "Webhook secret isn't set" }, { status: 503 });
  const body = await request.text();
  const signature = request.headers.get("stripe-signature") ?? "";
  let event: Stripe.Event | null = null;
  for (const secret of secrets) {
    try {
      event = getStripe().webhooks.constructEvent(body, signature, secret);
      break;
    } catch {
      // try the next endpoint's secret
    }
  }
  if (!event) return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  try {
    const result = await handleStripeEvent(event, { ...closetHooks, afterPaid: notifyPaid, afterRefund: notifyRefunded });
    return NextResponse.json({ received: true, result });
  } catch (e) {
    console.error("Stripe webhook failed", event.type, e);
    // A 500 makes Stripe retry later; the event isn't marked processed.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
}
