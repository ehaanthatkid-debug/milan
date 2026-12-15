import "server-only";
import Stripe from "stripe";
import { adminConfigured } from "@/lib/supabase/admin";

export class PaymentsNotConfigured extends Error {}

/** Payments work once a Stripe test key and the Supabase secret key are set. */
export function paymentsConfigured() {
  return !!process.env.STRIPE_SECRET_KEY && adminConfigured();
}

let client: Stripe | undefined;

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new PaymentsNotConfigured("Payments aren't set up yet.");
  // Hard rule: Milan runs Stripe in TEST mode only. Going live is a deliberate
  // decision for the adult who owns the Stripe account, and requires changing this line.
  if (!/^(sk|rk)_test_/.test(key)) {
    throw new Error("Milan only runs Stripe in test mode. Use a test secret key that starts with sk_test_.");
  }
  if (!client) {
    // STRIPE_API_BASE is only for the local test stand-in (tools/local-backend); leave it unset everywhere else.
    const base = process.env.STRIPE_API_BASE ? new URL(process.env.STRIPE_API_BASE) : null;
    client = new Stripe(key, {
      appInfo: { name: "Milan" },
      ...(base ? { host: base.hostname, port: Number(base.port), protocol: base.protocol === "http:" ? "http" : "https" } : {}),
    });
  }
  return client;
}
