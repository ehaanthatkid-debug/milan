"use client";

import { useRouter } from "next/navigation";
import { Eye, EyeOff, PencilLine, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/supabase/database.types";
import { formatCents } from "@/lib/vendors";
import { Field, FormError, SubmitButton, inputClass } from "@/components/ui/Form";

type TicketType = Tables<"ticket_types">;
type Availability = Record<string, { sold: number; held: number; remaining: number }>;

/** Ticket types with prices and capacity. Sold types can be hidden but not deleted. */
export function TicketTypesEditor({ eventId, types, availability }: { eventId: string; types: TicketType[]; availability: Availability }) {
  const [editing, setEditing] = useState<string | "new" | null>(types.length ? null : "new");
  return (
    <div className="space-y-3">
      {types.map((t) => {
        const a = availability[t.id] ?? { sold: 0, held: 0, remaining: t.capacity };
        return editing === t.id ? (
          <TicketTypeForm key={t.id} eventId={eventId} type={t} sold={a.sold} onDone={() => setEditing(null)} />
        ) : (
          <div key={t.id} className="flex flex-col gap-3 rounded-2xl border border-sand/80 bg-white/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-ink">
                {t.name} · {formatCents(t.price_cents)} {!t.active && <span className="ml-1 rounded-full bg-ink/[0.06] px-2 py-0.5 text-xs font-medium text-ink-soft">Hidden</span>}
              </p>
              <p className="text-sm text-ink-soft">
                {a.sold} sold · {a.remaining} left of {t.capacity}
                {a.held > 0 && ` · ${a.held} in checkout`}
                {t.description && ` · ${t.description}`}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => setEditing(t.id)} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-ink/5">
                <PencilLine className="size-4" /> Edit
              </button>
              <ToggleActive type={t} />
              {a.sold === 0 && <DeleteType type={t} />}
            </div>
          </div>
        );
      })}
      {editing === "new" ? (
        <TicketTypeForm eventId={eventId} sortOrder={types.length} sold={0} onDone={() => setEditing(null)} />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className="inline-flex h-11 items-center gap-2 rounded-full border border-dashed border-sand-deep px-5 text-sm font-medium text-ink hover:border-maroon/40">
          <Plus className="size-4" /> Add a ticket type
        </button>
      )}
    </div>
  );
}

function TicketTypeForm({ eventId, type, sortOrder = 0, sold, onDone }: { eventId: string; type?: TicketType; sortOrder?: number; sold: number; onDone: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(type?.name ?? "");
  const [description, setDescription] = useState(type?.description ?? "");
  const [price, setPrice] = useState(type ? String(type.price_cents / 100) : "");
  const [capacity, setCapacity] = useState(type ? String(type.capacity) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cents = Math.round(Number(price) * 100);
    const cap = Number(capacity);
    if (name.trim().length < 2) return setError("Name the ticket, e.g. General admission.");
    if (!Number.isFinite(cents) || cents < 100 || cents > 100000) return setError("Ticket prices are $1 to $1,000. Free events don't need tickets; people RSVP.");
    if (!Number.isInteger(cap) || cap < 1 || cap > 10000) return setError("Capacity is a whole number from 1 to 10,000.");
    if (cap < sold) return setError(`You've already sold ${sold}, so capacity can't be lower than that.`);
    setBusy(true);
    const supabase = createClient();
    const values = { name: name.trim(), description: description.trim(), price_cents: cents, capacity: cap };
    const { error } = type
      ? await supabase.from("ticket_types").update(values).eq("id", type.id)
      : await supabase.from("ticket_types").insert({ ...values, event_id: eventId, sort_order: sortOrder });
    setBusy(false);
    if (error) return setError("That didn't save. Try again.");
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-3 rounded-2xl border border-maroon/25 bg-white p-4 sm:grid-cols-2">
      <Field label="Ticket name" required>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={inputClass} placeholder="General admission" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price (USD)" required>
          <input type="number" min={1} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
        </Field>
        <Field label="How many" required>
          <input type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <Field label="Short description" className="sm:col-span-2">
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} className={inputClass} placeholder="e.g. Includes dinner" />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton busy={busy} className="h-10 px-5 text-sm">
          {type ? "Save" : "Add ticket type"}
        </SubmitButton>
        <button type="button" onClick={onDone} className="h-10 rounded-full px-4 text-sm font-medium text-ink-soft hover:bg-ink/5">
          Cancel
        </button>
        <FormError>{error}</FormError>
      </div>
    </form>
  );
}

function ToggleActive({ type }: { type: TicketType }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await createClient().from("ticket_types").update({ active: !type.active }).eq("id", type.id);
        setBusy(false);
        router.refresh();
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-ink/5 disabled:opacity-50"
    >
      {type.active ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {type.active ? "Stop selling" : "Sell again"}
    </button>
  );
}

function DeleteType({ type }: { type: TicketType }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm(`Delete "${type.name}"?`)) return;
        setBusy(true);
        await createClient().from("ticket_types").delete().eq("id", type.id);
        setBusy(false);
        router.refresh();
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-danger/[0.08] hover:text-danger disabled:opacity-50"
    >
      <Trash2 className="size-4" /> Delete
    </button>
  );
}
