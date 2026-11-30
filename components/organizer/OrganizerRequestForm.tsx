"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

const field =
  "w-full rounded-xl border border-sand-deep/70 bg-white px-3.5 text-ink placeholder:text-ink-mute focus:ring-2 focus:ring-maroon/25 focus:outline-none";

/** A customer asks to become an organizer; an admin approves it on the admin page. */
export function OrganizerRequestForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const [org, setOrg] = useState(defaultName);
  const [website, setWebsite] = useState("");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (org.trim().length < 2) return setError("Add the name of your group or organization.");
    if (website && !/^https?:\/\/\S+\.\S+/i.test(website.trim())) return setError("The link should start with https://");
    setBusy(true);
    setError(null);
    const { error } = await createClient()
      .from("organizer_requests")
      .insert({ organization_name: org.trim(), website: website.trim() || null, about: about.trim() });
    setBusy(false);
    if (error) {
      return setError(error.code === "23505" ? "You already have a request waiting for review." : "That didn't send. Try again.");
    }
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-[1.75rem] border border-sand/80 bg-white/80 p-5 shadow-card sm:p-7">
      <h2 className="font-display text-3xl text-ink">Become an organizer</h2>
      <p className="text-ink-soft">Tell us who you are. Once an admin approves you, you can submit events for review.</p>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink-soft">
          Group or organization name <span className="text-maroon">*</span>
        </span>
        <input value={org} onChange={(e) => setOrg(e.target.value)} maxLength={100} className={`${field} h-12`} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink-soft">Website or social page (optional)</span>
        <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={300} placeholder="https://" className={`${field} h-12`} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink-soft">What kind of events do you host? (optional)</span>
        <textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={1000} rows={3} className={`${field} py-3`} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="h-12 rounded-full bg-maroon px-7 font-semibold text-ivory transition-colors hover:bg-maroon-deep disabled:opacity-60"
      >
        {busy ? "Sending…" : "Send request"}
      </button>
    </form>
  );
}
