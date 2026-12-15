import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { sendWelcome } from "@/lib/notify";
import { adminConfigured } from "@/lib/supabase/admin";

/** Where Google sign-in and email confirmation links land: trade the one-time code for a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Google sign-in shows "By continuing, you agree to the Terms and Privacy Policy"; record it once.
      if (data.user) {
        await supabase.from("profiles").update({ accepted_terms_at: new Date().toISOString() }).eq("id", data.user.id).is("accepted_terms_at", null);
        if (adminConfigured()) await sendWelcome(data.user.id);
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }
  return NextResponse.redirect(`${origin}/sign-in?error=link&next=${encodeURIComponent(next)}`);
}
