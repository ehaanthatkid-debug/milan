import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

const secretKey = () => process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

export function adminConfigured() {
  return !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!secretKey();
}

/**
 * A Supabase client with the secret key: it bypasses row-level security, so it's
 * only used on the server for things people can't do themselves, like recording
 * payments from Stripe's webhooks. Never import this into client code.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = secretKey();
  if (!url || !key) throw new Error("SUPABASE_SECRET_KEY isn't set (see SETUP.md).");
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
