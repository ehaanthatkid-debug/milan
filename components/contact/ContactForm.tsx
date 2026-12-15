"use client";

import { CheckCircle2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { Field, FormError, SubmitButton, inputClass, selectClass, textareaClass } from "@/components/ui/Form";

const TOPICS = [
  { value: "general", label: "A question or idea" },
  { value: "listing", label: "A listing (event, vendor, or outfit)" },
  { value: "payment", label: "A payment, refund, or deposit" },
  { value: "safety", label: "Report a safety concern" },
  { value: "privacy", label: "My data or account" },
];

/** Messages go to the Milan admin inbox. Nothing is emailed out. */
export function ContactForm({ name: initialName = "", email: initialEmail = "" }: { name?: string; email?: string }) {
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [topic, setTopic] = useState("general");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // a field people can't see; bots fill it in
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (website) return setSent(true);
    if (!name.trim()) return setError("Add your name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Add an email we can reply to.");
    if (message.trim().length < 10) return setError("Tell us a little more (at least 10 characters).");
    setBusy(true);
    setError(null);
    const { error } = await createClient().from("contact_messages").insert({ name: name.trim(), email: email.trim(), topic, message: message.trim() });
    setBusy(false);
    if (error) return setError("That didn't send. Try again in a minute.");
    setSent(true);
  }

  if (sent) {
    return (
      <div className="rounded-[1.75rem] bg-leaf-soft p-6 text-leaf ring-1 ring-leaf/30">
        <p className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="size-5" /> Thanks, we got your message
        </p>
        <p className="mt-1 text-sm">A member of the Milan team will reply to {email || "you"}.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-[1.75rem] border border-sand/80 bg-white/80 p-5 shadow-card sm:p-7">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Your name" required>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" className={inputClass} />
        </Field>
        <Field label="Email" required>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="email" className={inputClass} />
        </Field>
      </div>
      <Field label="What's it about?">
        <select value={topic} onChange={(e) => setTopic(e.target.value)} className={selectClass}>
          {TOPICS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Message" required hint={`${message.length}/3000`}>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3000} rows={6} className={textareaClass} />
      </Field>
      <label className="sr-only" aria-hidden="true">
        Website
        <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </label>
      <FormError>{error}</FormError>
      <SubmitButton busy={busy} busyLabel="Sending…">
        Send message
      </SubmitButton>
    </form>
  );
}
