"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Star, X } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RsvpStatus } from "@/lib/supabase/types";
import { cn, formatCount } from "@/lib/utils";

const OPTIONS: { value: RsvpStatus | null; label: string; icon: typeof Check }[] = [
  { value: "going", label: "Going", icon: Check },
  { value: "interested", label: "Interested", icon: Star },
  { value: null, label: "Can't go", icon: X },
];

/** Free Going / Interested RSVP. Counts are real; who RSVP'd stays private. */
export function RsvpPanel({
  eventId,
  slug,
  live,
  signedIn,
  initialStatus,
  initialCounts,
}: {
  eventId: string;
  slug: string;
  live: boolean;
  signedIn: boolean;
  initialStatus: RsvpStatus | null;
  initialCounts: { going: number; interested: number };
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [counts, setCounts] = useState(initialCounts);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(next: RsvpStatus | null) {
    if (saving || next === status) return;
    const prev = status;
    const prevCounts = counts;
    const bump = (c: typeof counts, s: RsvpStatus | null, d: number) => (s ? { ...c, [s]: Math.max(0, c[s] + d) } : c);
    setStatus(next);
    setCounts(bump(bump(counts, prev, -1), next, 1));
    setSaving(true);
    setError(null);

    const supabase = createClient();
    const { error } =
      next === null
        ? await supabase.from("rsvps").delete().eq("event_id", eventId)
        : prev === null
          ? await supabase.from("rsvps").insert({ event_id: eventId, status: next })
          : await supabase.from("rsvps").update({ status: next }).eq("event_id", eventId);

    setSaving(false);
    if (error) {
      setStatus(prev);
      setCounts(prevCounts);
      setError("That didn't save. Check your connection and try again.");
    } else {
      router.refresh();
    }
  }

  const summary =
    counts.going + counts.interested === 0
      ? "Be the first to RSVP"
      : [counts.going && `${formatCount(counts.going)} going`, counts.interested && `${formatCount(counts.interested)} interested`]
          .filter(Boolean)
          .join(" · ");

  return (
    <div className="rounded-[1.5rem] border border-sand/80 bg-white/70 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-ink">
            {!live
              ? "RSVPs open once this event is approved"
              : status === "going"
                ? "You're going!"
                : status === "interested"
                  ? "You're interested"
                  : "Are you going?"}
          </p>
          <p className="text-sm text-ink-mute">{live ? `${summary} · RSVPs are free` : "Only you and Milan admins can see it for now."}</p>
        </div>
        {live && (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Your RSVP">
            {OPTIONS.map(({ value, label, icon: Icon }) => {
              const active = value === null ? status === null : status === value;
              const className = cn(
                "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-all active:scale-95",
                active && value !== null
                  ? "bg-maroon text-ivory"
                  : active
                    ? "bg-ink/10 text-ink"
                    : "border border-sand bg-white text-ink-soft hover:border-maroon/30",
              );
              if (!signedIn) {
                if (value === null) return null;
                return (
                  <Link key={label} href={`/sign-in?next=/events/${slug}`} className={className}>
                    <Icon className="size-4" /> {label}
                  </Link>
                );
              }
              return (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={saving}
                  onClick={() => choose(value)}
                  className={cn(className, "disabled:opacity-70")}
                >
                  <Icon className="size-4" /> {label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {live && !signedIn && <p className="mt-3 text-sm text-ink-mute">Sign in to RSVP. It&apos;s free.</p>}
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
