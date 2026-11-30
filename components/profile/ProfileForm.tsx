"use client";

import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { CITY_SUGGESTIONS } from "@/lib/events";

const field =
  "h-12 w-full rounded-xl border border-sand-deep/70 bg-white px-3.5 text-ink placeholder:text-ink-mute focus:ring-2 focus:ring-maroon/25 focus:outline-none";

export function ProfileForm({ userId, name, city }: { userId: string; name: string; city: string }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(name);
  const [home, setHome] = useState(city);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (displayName.trim().length < 2) return setState("error");
    setState("saving");
    const { error } = await createClient()
      .from("profiles")
      .update({ display_name: displayName.trim(), city: home.trim() || null })
      .eq("id", userId);
    setState(error ? "error" : "saved");
    if (!error) router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink-soft">Name</span>
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} className={field} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink-soft">City</span>
        <input value={home} onChange={(e) => setHome(e.target.value)} list="profile-cities" maxLength={60} className={field} />
        <datalist id="profile-cities">
          {CITY_SUGGESTIONS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      <button
        type="submit"
        disabled={state === "saving"}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-maroon px-6 font-semibold text-ivory transition-colors hover:bg-maroon-deep disabled:opacity-60"
      >
        {state === "saved" ? <Check className="size-4" /> : null}
        {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save"}
      </button>
      {state === "error" && <p className="text-sm text-danger sm:col-span-3">That didn&apos;t save. Names need at least 2 characters.</p>}
    </form>
  );
}
