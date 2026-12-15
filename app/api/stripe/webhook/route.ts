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
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook secret isn't set" }, { status: 503 });
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, request.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  try {
    const result = await handleStripeEvent(event, { ...closetHooks, afterPaid: notifyPaid, afterRefund: notifyRefunded });
    return NextResponse.json({ received: true, result });
  } catch (e) {
    console.error("Stripe webhook failed", event.type, e);
    // A 500 makes Stripe retry later; the event isn't marked processed.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
}
