"use client";

/** Asks the server to send the email for something just done here. Fire and forget. */
export function notify(body: { type: "welcome" } | { type: "booking"; id: string } | { type: "reviewed"; kind: "event" | "vendor" | "listing" | "organizer_request"; id: string }) {
  void fetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
}
