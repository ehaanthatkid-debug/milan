import type { EventStatus } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

const STYLES: Record<EventStatus, { label: string; className: string }> = {
  pending: { label: "Waiting for review", className: "bg-saffron-soft text-maroon-ink ring-gold/40" },
  approved: { label: "Live", className: "bg-leaf-soft text-leaf ring-leaf/30" },
  rejected: { label: "Not approved", className: "bg-danger/[0.08] text-danger ring-danger/30" },
  cancelled: { label: "Cancelled", className: "bg-ink/[0.06] text-ink-soft ring-ink/15" },
};

export function StatusBadge({ status, className }: { status: EventStatus; className?: string }) {
  const s = STYLES[status];
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1", s.className, className)}>{s.label}</span>
  );
}
