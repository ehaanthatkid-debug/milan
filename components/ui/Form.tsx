import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Shared input styling for every form on the site. */
export const fieldClass =
  "w-full rounded-xl border border-sand-deep/70 bg-white px-3.5 text-ink placeholder:text-ink-mute focus:ring-2 focus:ring-maroon/25 focus:outline-none disabled:bg-ivory-100 disabled:text-ink-mute";

export const inputClass = cn(fieldClass, "h-12");
export const selectClass = cn(fieldClass, "h-12 cursor-pointer");
export const textareaClass = cn(fieldClass, "py-3");

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-[1.75rem] border border-sand/80 bg-white/70 p-5 sm:p-7">
      <legend className="font-display px-1 text-2xl text-ink">{title}</legend>
      {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function Field({
  label,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-medium text-ink-soft">
        <span>
          {label}
          {required && <span className="text-maroon"> *</span>}
        </span>
        {hint && <span className="text-right text-xs font-normal text-ink-mute">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm font-medium text-danger">
      {children}
    </p>
  );
}

export function SubmitButton({ busy, children, busyLabel = "Saving…", className }: { busy: boolean; children: ReactNode; busyLabel?: string; className?: string }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className={cn("h-12 rounded-full bg-maroon px-8 font-semibold text-ivory transition-colors hover:bg-maroon-deep disabled:opacity-60", className)}
    >
      {busy ? busyLabel : children}
    </button>
  );
}

export const isWebUrl = (s: string) => /^https?:\/\/[^\s.]+\.\S+/i.test(s.trim());
