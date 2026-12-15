"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AvailabilityCalendar } from "./AvailabilityCalendar";

/** The vendor taps days to mark them unavailable; customers can't request those days. */
export function AvailabilityEditor({ vendorId, blocked, today }: { vendorId: string; blocked: string[]; today: string }) {
  const [days, setDays] = useState(() => new Set(blocked));
  const [busyDay, setBusyDay] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(day: string, block: boolean) {
    setBusyDay(day);
    setError(null);
    const supabase = createClient();
    const { error } = block
      ? await supabase.from("vendor_blocked_dates").insert({ vendor_id: vendorId, day })
      : await supabase.from("vendor_blocked_dates").delete().eq("vendor_id", vendorId).eq("day", day);
    setBusyDay(null);
    if (error) return setError("That didn't save. Try again.");
    setDays((prev) => {
      const next = new Set(prev);
      if (block) next.add(day);
      else next.delete(day);
      return next;
    });
  }

  return (
    <div className="max-w-md">
      <AvailabilityCalendar blocked={days} today={today} mode="edit" onToggle={toggle} busyDay={busyDay} />
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
