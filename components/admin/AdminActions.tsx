"use client";

import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notify } from "@/lib/notify-client";
import type { AppRole } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

const btn = "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors disabled:opacity-50";

function useAction(after?: Parameters<typeof notify>[0]) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    const { error } = await fn();
    setBusy(false);
    if (error) setError(error.message);
    else {
      if (after) notify(after);
      router.refresh();
    }
  }
  return { busy, error, run };
}

/** Approve, or reject with a reason the organizer will see. Also used to take a live event down. */
export function ReviewEventActions({ eventId, live = false }: { eventId: string; live?: boolean }) {
  const { busy, error, run } = useAction({ type: "reviewed", kind: "event", id: eventId });
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const supabase = createClient();

  return (
    <div className="space-y-2">
      {rejecting ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            autoFocus
            placeholder="Reason the organizer will see"
            className="h-9 min-w-0 flex-1 rounded-full border border-sand-deep/70 bg-white px-3.5 text-sm focus:ring-2 focus:ring-maroon/25 focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || reason.trim().length < 3}
              onClick={() => run(() => supabase.rpc("review_event", { target_event: eventId, approve: false, reason: reason.trim() }))}
              className={cn(btn, "bg-danger text-ivory hover:bg-danger/90")}
            >
              {live ? "Take down" : "Reject"}
            </button>
            <button type="button" onClick={() => setRejecting(false)} className={cn(btn, "text-ink-soft hover:bg-ink/5")}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!live && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => supabase.rpc("review_event", { target_event: eventId, approve: true }))}
              className={cn(btn, "bg-leaf text-ivory hover:bg-leaf/90")}
            >
              <Check className="size-4" /> Approve
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => setRejecting(true)} className={cn(btn, "border border-sand bg-white text-ink hover:border-danger/40 hover:text-danger")}>
            <X className="size-4" /> {live ? "Take down" : "Reject"}
          </button>
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

export function OrganizerRequestActions({ requestId }: { requestId: string }) {
  const { busy, error, run } = useAction({ type: "reviewed", kind: "organizer_request", id: requestId });
  const supabase = createClient();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => supabase.rpc("review_organizer_request", { target_request: requestId, approve: true }))}
          className={cn(btn, "bg-leaf text-ivory hover:bg-leaf/90")}
        >
          <Check className="size-4" /> Approve
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => supabase.rpc("review_organizer_request", { target_request: requestId, approve: false }))}
          className={cn(btn, "border border-sand bg-white text-ink hover:border-danger/40 hover:text-danger")}
        >
          <X className="size-4" /> Decline
        </button>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

const ROLE_LABELS: Record<AppRole, string> = { customer: "Customer", organizer: "Organizer", vendor: "Vendor", admin: "Admin" };

export function RoleSelect({ userId, role, name, disabled }: { userId: string; role: AppRole; name: string; disabled?: boolean }) {
  const { busy, error, run } = useAction();
  const supabase = createClient();
  return (
    <div>
      <select
        value={role}
        disabled={busy || disabled}
        aria-label={`Role for ${name}`}
        onChange={(e) => {
          const next = e.target.value as AppRole;
          if (next === "admin" && !window.confirm(`Make ${name} an admin? Admins can approve events and change anyone's role.`)) return;
          run(() => supabase.rpc("set_user_role", { target_user: userId, new_role: next }));
        }}
        className="h-9 cursor-pointer rounded-full border border-sand bg-white px-3 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-60"
      >
        {(Object.keys(ROLE_LABELS) as AppRole[]).map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

/** Records that an admin re-checked a live event against its official source today. */
export function MarkCheckedButton({ eventId }: { eventId: string }) {
  const { busy, error, run } = useAction();
  const supabase = createClient();
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={busy}
        onClick={() => run(() => supabase.rpc("mark_event_checked", { target_event: eventId }))}
        className={cn(btn, "border border-sand bg-white text-ink hover:border-leaf/40 hover:text-leaf")}
      >
        <Check className="size-4" /> Mark checked today
      </button>
      {error && <span className="mt-1 text-xs text-danger">{error}</span>}
    </span>
  );
}

/** Approve or reject a vendor application, or remove a live vendor. */
export function ReviewVendorActions({ vendorId, live = false }: { vendorId: string; live?: boolean }) {
  const { busy, error, run } = useAction({ type: "reviewed", kind: "vendor", id: vendorId });
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const supabase = createClient();
  const decide = (status: "approved" | "rejected" | "removed") =>
    run(() => supabase.rpc("review_vendor", { target_vendor: vendorId, new_status: status, reason: reason.trim() || null }));
  return (
    <div className="space-y-2">
      {rejecting ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            autoFocus
            placeholder="Reason the vendor will see"
            className="h-9 min-w-0 flex-1 rounded-full border border-sand-deep/70 bg-white px-3.5 text-sm focus:ring-2 focus:ring-maroon/25 focus:outline-none"
          />
          <div className="flex gap-2">
            <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => decide(live ? "removed" : "rejected")} className={cn(btn, "bg-danger text-ivory hover:bg-danger/90")}>
              {live ? "Remove" : "Reject"}
            </button>
            <button type="button" onClick={() => setRejecting(false)} className={cn(btn, "text-ink-soft hover:bg-ink/5")}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!live && (
            <button type="button" disabled={busy} onClick={() => decide("approved")} className={cn(btn, "bg-leaf text-ivory hover:bg-leaf/90")}>
              <Check className="size-4" /> Approve
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => setRejecting(true)} className={cn(btn, "border border-sand bg-white text-ink hover:border-danger/40 hover:text-danger")}>
            <X className="size-4" /> {live ? "Remove" : "Reject"}
          </button>
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

export function RemoveReviewButton({ reviewId }: { reviewId: string }) {
  const { busy, error, run } = useAction();
  const supabase = createClient();
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={busy}
        onClick={() => window.confirm("Remove this review from the vendor's page?") && run(() => supabase.rpc("remove_review", { target_review: reviewId }))}
        className={cn(btn, "border border-sand bg-white text-ink hover:border-danger/40 hover:text-danger")}
      >
        <X className="size-4" /> Remove review
      </button>
      {error && <span className="mt-1 text-xs text-danger">{error}</span>}
    </span>
  );
}

/** Approve or reject a Festive Closet listing, or remove a live one. */
export function ReviewListingActions({ listingId, live = false }: { listingId: string; live?: boolean }) {
  const { busy, error, run } = useAction({ type: "reviewed", kind: "listing", id: listingId });
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const supabase = createClient();
  const decide = (status: "approved" | "rejected" | "removed") =>
    run(() => supabase.rpc("review_closet_listing", { target_listing: listingId, new_status: status, reason: reason.trim() || null }));
  return (
    <div className="space-y-2">
      {rejecting ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus placeholder="Reason the owner will see" className="h-9 min-w-0 flex-1 rounded-full border border-sand-deep/70 bg-white px-3.5 text-sm focus:ring-2 focus:ring-maroon/25 focus:outline-none" />
          <div className="flex gap-2">
            <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => decide(live ? "removed" : "rejected")} className={cn(btn, "bg-danger text-ivory hover:bg-danger/90")}>
              {live ? "Remove" : "Reject"}
            </button>
            <button type="button" onClick={() => setRejecting(false)} className={cn(btn, "text-ink-soft hover:bg-ink/5")}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!live && (
            <button type="button" disabled={busy} onClick={() => decide("approved")} className={cn(btn, "bg-leaf text-ivory hover:bg-leaf/90")}>
              <Check className="size-4" /> Approve
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => setRejecting(true)} className={cn(btn, "border border-sand bg-white text-ink hover:border-danger/40 hover:text-danger")}>
            <X className="size-4" /> {live ? "Remove" : "Reject"}
          </button>
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

/** For a damage report: keep part or all of the deposit, or release it. */
export function DepositDecision({ orderId, depositCents }: { orderId: string; depositCents: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(depositCents / 100));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function decide(action: "capture" | "release") {
    if (action === "capture" && !window.confirm(`Charge the renter $${amount} of the deposit for damage? The rest is released.`)) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/admin/closet/${orderId}/deposit`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, amountCents: Math.round(Number(amount) * 100) }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "That didn't work.");
    router.refresh();
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1 text-sm text-ink-soft">
        $<input type="number" min={0.5} step="0.01" max={depositCents / 100} value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 w-24 rounded-full border border-sand-deep/70 bg-white px-3 text-sm" aria-label="Amount to keep" />
      </label>
      <button type="button" disabled={busy} onClick={() => decide("capture")} className={cn(btn, "bg-danger text-ivory hover:bg-danger/90")}>
        Keep for damage
      </button>
      <button type="button" disabled={busy} onClick={() => decide("release")} className={cn(btn, "border border-sand bg-white text-ink hover:border-leaf/40 hover:text-leaf")}>
        Release deposit
      </button>
      {error && <span className="text-sm text-danger">{error}</span>}
    </div>
  );
}

export function MarkHandledButton({ messageId, handled }: { messageId: string; handled: boolean }) {
  const { busy, run } = useAction();
  const supabase = createClient();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => run(() => supabase.from("contact_messages").update({ handled: !handled }).eq("id", messageId))}
      className={cn(btn, handled ? "text-ink-soft hover:bg-ink/5" : "border border-sand bg-white text-ink hover:border-leaf/40 hover:text-leaf")}
    >
      <Check className="size-4" /> {handled ? "Mark as not handled" : "Mark handled"}
    </button>
  );
}
