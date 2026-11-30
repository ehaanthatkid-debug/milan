import { BRAND } from "./brand";
import { hhmm } from "./events";
import type { EventRecord } from "./supabase/types";

type CalEvent = Pick<EventRecord, "id" | "slug" | "title" | "summary" | "event_date" | "start_time" | "end_time" | "venue_name" | "address">;

const TZ = "America/Los_Angeles";

/** Start and end as local wall-clock "YYYYMMDDTHHMMSS". Without an end time, assume two hours. */
function span(e: CalEvent) {
  const [y, m, d] = e.event_date.split("-").map(Number);
  const [sh, sm] = hhmm(e.start_time).split(":").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, sh, sm));
  let end: Date;
  if (e.end_time) {
    const [eh, em] = hhmm(e.end_time).split(":").map(Number);
    end = new Date(Date.UTC(y, m - 1, d, eh, em));
    if (end <= start) end.setUTCDate(end.getUTCDate() + 1); // ends after midnight
  } else {
    end = new Date(start.getTime() + 2 * 3_600_000);
  }
  const fmt = (t: Date) => t.toISOString().slice(0, 19).replace(/[-:]/g, "");
  return { start: fmt(start), end: fmt(end) };
}

const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

/** Link that opens Google Calendar with the event filled in. */
export function googleCalendarUrl(e: CalEvent, pageUrl: string) {
  const { start, end } = span(e);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${start}/${end}`,
    ctz: TZ,
    location: `${e.venue_name}, ${e.address}`,
    details: `${e.summary}\n\n${pageUrl}`.trim(),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** Downloads an .ics file (Apple Calendar, Outlook, and most others) with one or more events. */
export function downloadCalendarFile(events: CalEvent[], filename: string, origin: string) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
  const lines = events.flatMap((e) => {
    const { start, end } = span(e);
    return [
      "BEGIN:VEVENT",
      `UID:${e.id}@${BRAND.name.toLowerCase()}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=${TZ}:${start}`,
      `DTEND;TZID=${TZ}:${end}`,
      `SUMMARY:${escapeText(e.title)}`,
      `LOCATION:${escapeText(`${e.venue_name}, ${e.address}`)}`,
      `DESCRIPTION:${escapeText(`${e.summary}\n\n${origin}/events/${e.slug}`.trim())}`,
      `URL:${origin}/events/${e.slug}`,
      "END:VEVENT",
    ];
  });
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${BRAND.name}//Events//EN`,
    "CALSCALE:GREGORIAN",
    ...lines,
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
