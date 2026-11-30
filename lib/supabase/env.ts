/**
 * The Supabase project URL and publishable key. Both are safe to ship to the
 * browser — what each visitor can do is enforced by row-level security in the
 * database. They come from environment variables (.env.local on your computer,
 * Project Settings → Environment Variables on Vercel), never from the code.
 */
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase isn't configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see README).",
    );
  }
  return { url, key };
}
