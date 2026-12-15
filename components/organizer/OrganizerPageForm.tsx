"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Organizer } from "@/lib/supabase/types";
import { Field, FormError, SubmitButton, inputClass, isWebUrl, textareaClass } from "@/components/ui/Form";

/** The public organizer page's name, bio, and website. */
export function OrganizerPageForm({ organizer }: { organizer: Organizer }) {
  const router = useRouter();
  const [name, setName] = useState(organizer.name);
  const [bio, setBio] = useState(organizer.bio);
  const [website, setWebsite] = useState(organizer.website ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setMessage({ ok: false, text: "Add your group's name." });
    if (website && !isWebUrl(website)) return setMessage({ ok: false, text: "The website should start with https://" });
    setBusy(true);
    const { error } = await createClient()
      .from("organizers")
      .update({ name: name.trim(), bio: bio.trim(), website: website.trim() || null })
      .eq("id", organizer.id);
    setBusy(false);
    setMessage(error ? { ok: false, text: "That didn't save. Try again." } : { ok: true, text: "Saved." });
    if (!error) router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Name" required>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={inputClass} />
      </Field>
      <Field label="Website or social page">
        <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={300} placeholder="https://" className={inputClass} />
      </Field>
      <Field label="About your group" hint={`${bio.length}/1000`} className="sm:col-span-2">
        <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={1000} rows={3} className={textareaClass} />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton busy={busy} className="h-11 px-6">
          Save page
        </SubmitButton>
        {message && (message.ok ? <span className="text-sm text-leaf">{message.text}</span> : <FormError>{message.text}</FormError>)}
      </div>
    </form>
  );
}
