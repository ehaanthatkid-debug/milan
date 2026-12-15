"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn, toISODate } from "@/lib/utils";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * A month of days. Blocked days are crossed out. In "pick" mode a free day can
 * be chosen; in "edit" mode tapping a future day toggles it blocked.
 */
export function AvailabilityCalendar({
  blocked,
  today,
  mode = "view",
  selected,
  onSelect,
  onToggle,
  busyDay,
}: {
  blocked: Set<string>;
  today: string;
  mode?: "view" | "pick" | "edit";
  selected?: string;
  onSelect?: (day: string) => void;
  onToggle?: (day: string, block: boolean) => void;
  busyDay?: string | null;
}) {
  const [y0, m0] = today.split("-").map(Number);
  const [view, setView] = useState({ y: y0, m: m0 - 1 });
  const first = new Date(view.y, view.m, 1);
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: first.getDay() }, () => null);
  for (let d = 1; d <= days; d++) cells.push(toISODate(new Date(view.y, view.m, d)));
  while (cells.length % 7) cells.push(null);
  const isCurrentMonth = view.y === y0 && view.m === m0 - 1;

  function shift(delta: number) {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  }

  return (
    <div className="rounded-2xl border border-sand/80 bg-white/70 p-3 sm:p-4">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} disabled={isCurrentMonth} aria-label="Previous month" className="grid size-9 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-30">
          <ChevronLeft className="size-5" />
        </button>
        <p className="font-display text-lg text-ink">{first.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</p>
        <button type="button" onClick={() => shift(1)} aria-label="Next month" className="grid size-9 place-items-center rounded-full hover:bg-ink/5">
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-[0.68rem] font-semibold tracking-wider text-ink-mute">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (!day) return <span key={`b${i}`} />;
          const past = day < today;
          const isBlocked = blocked.has(day);
          const isSelected = day === selected;
          const clickable = !past && (mode === "edit" || (mode === "pick" && !isBlocked));
          return (
            <button
              key={day}
              type="button"
              disabled={!clickable || busyDay === day}
              aria-pressed={mode === "edit" ? isBlocked : isSelected}
              aria-label={`${new Date(day + "T12:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}${isBlocked ? ", unavailable" : ""}`}
              onClick={() => (mode === "edit" ? onToggle?.(day, !isBlocked) : onSelect?.(day))}
              className={cn(
                "relative grid aspect-square place-items-center rounded-xl text-sm transition-colors",
                past && "text-ink-mute/40",
                !past && !isBlocked && "text-ink",
                isBlocked && !past && "bg-ink/[0.06] text-ink-mute line-through",
                isSelected && "bg-maroon font-semibold text-ivory no-underline",
                clickable && !isSelected && "hover:bg-maroon-soft",
                day === today && !isSelected && "ring-1 ring-maroon/40",
              )}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-mute">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-4 rounded bg-ink/[0.08]" /> Unavailable
        </span>
        {mode === "edit" && <span>Tap a day to mark it unavailable or available again.</span>}
      </p>
    </div>
  );
}
