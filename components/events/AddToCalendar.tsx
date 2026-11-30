"use client";

import { CalendarPlus } from "lucide-react";
import { downloadCalendarFile, googleCalendarUrl } from "@/lib/calendar";
import type { EventListing } from "@/lib/events";

/** Google Calendar link plus an .ics download for Apple Calendar, Outlook, and others. */
export function AddToCalendar({ event }: { event: EventListing }) {
  const filename = `${event.slug}.ics`;
  const button =
    "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-sand bg-white px-4 text-sm font-medium text-ink transition-colors hover:border-maroon/30 hover:text-maroon";
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={button}
        onClick={() => window.open(googleCalendarUrl(event, window.location.href), "_blank", "noopener,noreferrer")}
      >
        <CalendarPlus className="size-4" /> Google Calendar
      </button>
      <button type="button" className={button} onClick={() => downloadCalendarFile([event], filename, window.location.origin)}>
        <CalendarPlus className="size-4" /> Apple / Outlook (.ics)
      </button>
    </div>
  );
}
