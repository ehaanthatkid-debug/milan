"use client";

import { useRouter } from "next/navigation";
import { PencilLine, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { UNIT_LABEL, formatCents, type PriceUnit, type VendorService } from "@/lib/vendors";
import { Field, FormError, SubmitButton, inputClass, selectClass, textareaClass } from "@/components/ui/Form";

const UNITS: PriceUnit[] = ["event", "hour", "person", "day"];

/** Services and prices. Changes show right away and don't need review. */
export function ServicesEditor({ vendorId, services }: { vendorId: string; services: VendorService[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(services.length ? null : "new");
  return (
    <div className="space-y-3">
      {services.map((s) =>
        editing === s.id ? (
          <ServiceForm key={s.id} vendorId={vendorId} service={s} onDone={() => setEditing(null)} />
        ) : (
          <div key={s.id} className="flex flex-col gap-3 rounded-2xl border border-sand/80 bg-white/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-ink">{s.name}</p>
              <p className="text-sm text-ink-soft">
                {formatCents(s.price_cents)} {UNIT_LABEL[s.unit]}
                {s.description && ` · ${s.description}`}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => setEditing(s.id)} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-ink/5">
                <PencilLine className="size-4" /> Edit
              </button>
              <DeleteService id={s.id} name={s.name} />
            </div>
          </div>
        ),
      )}
      {editing === "new" ? (
        <ServiceForm vendorId={vendorId} sortOrder={services.length} onDone={() => setEditing(null)} />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className="inline-flex h-11 items-center gap-2 rounded-full border border-dashed border-sand-deep px-5 text-sm font-medium text-ink hover:border-maroon/40">
          <Plus className="size-4" /> Add a service
        </button>
      )}
    </div>
  );
}

function ServiceForm({ vendorId, service, sortOrder = 0, onDone }: { vendorId: string; service?: VendorService; sortOrder?: number; onDone: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(service?.name ?? "");
  const [description, setDescription] = useState(service?.description ?? "");
  const [price, setPrice] = useState(service ? String(service.price_cents / 100) : "");
  const [unit, setUnit] = useState<PriceUnit>(service?.unit ?? "event");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cents = Math.round(Number(price) * 100);
    if (name.trim().length < 2) return setError("Name the service.");
    if (!Number.isFinite(cents) || cents < 0 || cents > 10000000) return setError("Enter a price between $0 and $100,000.");
    setBusy(true);
    const supabase = createClient();
    const values = { name: name.trim(), description: description.trim(), price_cents: cents, unit };
    const { error } = service
      ? await supabase.from("vendor_services").update(values).eq("id", service.id)
      : await supabase.from("vendor_services").insert({ ...values, vendor_id: vendorId, sort_order: sortOrder });
    setBusy(false);
    if (error) return setError("That didn't save. Try again.");
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-3 rounded-2xl border border-maroon/25 bg-white p-4 sm:grid-cols-2">
      <Field label="Service" required>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inputClass} placeholder="e.g. Bridal mehndi" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price (USD)" required>
          <input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Per">
          <select value={unit} onChange={(e) => setUnit(e.target.value as PriceUnit)} className={selectClass}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABEL[u].replace("per ", "")}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="What's included" className="sm:col-span-2">
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={2} className={textareaClass} />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton busy={busy} className="h-10 px-5 text-sm">
          {service ? "Save" : "Add service"}
        </SubmitButton>
        <button type="button" onClick={onDone} className="h-10 rounded-full px-4 text-sm font-medium text-ink-soft hover:bg-ink/5">
          Cancel
        </button>
        <FormError>{error}</FormError>
      </div>
    </form>
  );
}

function DeleteService({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm(`Remove "${name}"? Past bookings keep their details.`)) return;
        setBusy(true);
        await createClient().from("vendor_services").delete().eq("id", id);
        setBusy(false);
        router.refresh();
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-danger/[0.08] hover:text-danger disabled:opacity-50"
    >
      <Trash2 className="size-4" /> Remove
    </button>
  );
}
