"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Posts to one of the site's API routes. If the answer has a `url` (Stripe
 * Checkout, onboarding), it goes there; otherwise it refreshes the page.
 */
export function ApiButton({
  endpoint,
  body,
  children,
  confirm,
  askReason,
  className,
  variant = "primary",
}: {
  endpoint: string;
  body?: object;
  children: ReactNode;
  confirm?: string;
  askReason?: string;
  className?: string;
  variant?: "primary" | "outline" | "danger" | "quiet";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    let reason: string | null = null;
    if (askReason) {
      reason = window.prompt(askReason);
      if (reason === null) return;
    } else if (confirm && !window.confirm(confirm)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, ...(reason !== null ? { reason } : {}) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      if (data.url) {
        window.location.assign(data.url);
        return;
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  }

  const styles = {
    primary: "bg-maroon text-ivory hover:bg-maroon-deep",
    outline: "border border-sand bg-white text-ink hover:border-maroon/30",
    danger: "border border-sand bg-white text-ink hover:border-danger/40 hover:text-danger",
    quiet: "text-ink-soft hover:bg-danger/[0.08] hover:text-danger",
  };
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" onClick={go} disabled={busy} className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors disabled:opacity-60", styles[variant], className)}>
        {busy ? "One moment…" : children}
      </button>
      {error && (
        <span role="alert" className="max-w-sm text-sm text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
