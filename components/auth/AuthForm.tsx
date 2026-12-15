"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/lib/notify-client";
import { SegmentedControl } from "@/components/ui/Filters";
import { cn } from "@/lib/utils";

type Mode = "sign-in" | "sign-up";

const input =
  "h-12 w-full rounded-xl border border-sand-deep/70 bg-white px-3.5 text-ink placeholder:text-ink-mute focus:ring-2 focus:ring-maroon/25 focus:outline-none";

function friendly(message: string) {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match an account.";
  if (/email not confirmed/i.test(message)) return "Confirm your email first. Check your inbox for the link.";
  if (/already registered|already exists/i.test(message)) return "There's already an account with that email. Sign in instead.";
  if (/password/i.test(message) && /characters|weak|short/i.test(message)) return "Use a password with at least 8 characters.";
  if (/provider is not enabled/i.test(message)) return "Google sign-in isn't turned on yet. Use email for now.";
  if (/rate limit/i.test(message)) return "Too many tries. Wait a few minutes and try again.";
  return message;
}

export function AuthForm({ next, initialError }: { next: string; initialError?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const callback = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function google() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback() } });
    if (error) {
      setError(friendly(error.message));
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "sign-up" && name.trim().length < 2) return setError("Add your name so organizers know who's coming.");
    if (mode === "sign-up" && !agreed) return setError("Please agree to the Terms of Service and Privacy Policy to create an account.");
    if (password.length < 8) return setError("Use a password with at least 8 characters.");
    setBusy(true);
    const supabase = createClient();
    if (mode === "sign-in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(friendly(error.message));
        setBusy(false);
        return;
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: callback(), data: { full_name: name.trim(), accepted_terms: "true" } },
      });
      if (error) {
        setError(friendly(error.message));
        setBusy(false);
        return;
      }
      if (data.session) notify({ type: "welcome" });
      if (!data.session) {
        // Email confirmation is on: Supabase sent a link to this address.
        setSentTo(email);
        setBusy(false);
        return;
      }
    }
    router.replace(next);
    router.refresh();
  }

  if (sentTo) {
    return (
      <div className="rounded-[1.75rem] border border-sand/80 bg-white/80 p-6 text-center shadow-card sm:p-8">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-leaf-soft text-leaf">
          <MailCheck className="size-6" />
        </span>
        <h2 className="font-display mt-4 text-3xl text-ink">Check your email</h2>
        <p className="mt-2 text-ink-soft">
          We sent a confirmation link to <span className="font-medium text-ink">{sentTo}</span>. Open it on this device to finish
          creating your account.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[1.75rem] border border-sand/80 bg-white/80 p-5 shadow-card sm:p-7">
      <SegmentedControl
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        layoutGroup="auth-mode"
        className="w-full [&>button]:flex-1 [&>button]:justify-center"
        options={[
          { value: "sign-in", label: "Sign in" },
          { value: "sign-up", label: "Create account" },
        ]}
      />

      <button
        type="button"
        onClick={google}
        disabled={busy}
        className="mt-6 inline-flex h-12 w-full items-center justify-center gap-3 rounded-full border border-sand bg-white font-medium text-ink transition-colors hover:border-maroon/30 disabled:opacity-60"
      >
        <GoogleMark /> Continue with Google
      </button>
      <p className="mt-2 text-center text-xs text-ink-mute">
        By continuing with Google, you agree to the{" "}
        <Link href="/terms" className="underline hover:text-maroon">Terms of Service</Link> and{" "}
        <Link href="/privacy" className="underline hover:text-maroon">Privacy Policy</Link>.
      </p>

      <div className="my-6 flex items-center gap-3 text-xs font-semibold tracking-[0.16em] text-ink-mute uppercase">
        <span className="h-px flex-1 bg-sand" /> or with email <span className="h-px flex-1 bg-sand" />
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode === "sign-up" && (
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-soft">Your name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={input} />
          </label>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-soft">Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required className={input} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-soft">Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            required
            minLength={8}
            className={input}
          />
          {mode === "sign-up" && <span className="mt-1 block text-xs text-ink-mute">At least 8 characters.</span>}
        </label>
        {mode === "sign-up" && (
          <label className="flex items-start gap-3 text-sm text-ink-soft">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-maroon" />
            <span>
              I agree to the{" "}
              <Link href="/terms" target="_blank" className="font-medium text-maroon underline">Terms of Service</Link> and{" "}
              <Link href="/privacy" target="_blank" className="font-medium text-maroon underline">Privacy Policy</Link>.
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className={cn(
            "h-12 w-full rounded-full bg-maroon font-semibold text-ivory transition-colors hover:bg-maroon-deep disabled:opacity-60",
          )}
        >
          {busy ? "One moment…" : mode === "sign-in" ? "Sign in" : "Create account"}
        </button>
      </form>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
    </svg>
  );
}
