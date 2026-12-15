import "server-only";
import { sendEmail } from "@/lib/email";
import { addDays, todayInSeattle } from "@/lib/events";
import type { Order } from "@/lib/payments";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCents } from "@/lib/vendors";
import { formatLongDate } from "@/lib/utils";

/** Who to email about each thing that happens on Milan, and what to say. All transactional. */

const date = (d: string) => formatLongDate(d);

export async function sendWelcome(userId: string) {
  await sendEmail({
    userId,
    template: "welcome",
    relatedId: "welcome",
    content: {
      subject: "Welcome to Milan",
      lines: [
        "Your Milan account is ready. You can RSVP to events, request vendor bookings, and rent or buy festive wear.",
        "Hosting events or running a business? You can apply to list them from your profile.",
      ],
      cta: { label: "Go to your profile", path: "/profile" },
    },
  });
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export async function notifyPaid(order: Order) {
  const where = order.kind === "ticket" ? "/profile#tickets" : order.kind === "booking" ? "/profile#bookings" : "/profile#rentals";
  await sendEmail({
    userId: order.buyer_id,
    template: "receipt",
    relatedId: order.id,
    content: {
      subject: `Receipt: ${order.description}`.slice(0, 120),
      lines: [
        `Thanks for your payment. ${order.description}.`,
        `Price ${formatCents(order.subtotal_cents)} + Milan service fee ${formatCents(order.fee_cents)} = ${formatCents(order.total_cents)} total, paid by card through Stripe.`,
        order.kind === "ticket" ? "Your tickets, with codes to show at the door, are on your profile." : "You can follow it on your profile.",
      ],
      cta: { label: order.kind === "ticket" ? "See your tickets" : "See your order", path: where },
    },
  });
  const sellerPath = order.kind === "ticket" && order.event_id ? `/organizer/events/${order.event_id}/tickets` : order.kind === "booking" ? "/vendor" : "/closet/mine";
  await sendEmail({
    userId: order.seller_id,
    template: "sale",
    relatedId: order.id,
    content: {
      subject: `New sale: ${order.description}`.slice(0, 120),
      lines: [
        `${order.buyer_name || "A customer"} paid for: ${order.description}.`,
        `Your share is ${formatCents(order.subtotal_cents)}. It goes to your Stripe account and pays out on Stripe's schedule.`,
      ],
      cta: { label: "View details", path: sellerPath },
    },
  });
}

export async function notifyRefunded(order: Order) {
  await sendEmail({
    userId: order.buyer_id,
    template: "refund",
    relatedId: order.id,
    content: {
      subject: `Refund: ${order.description}`.slice(0, 120),
      lines: [`We refunded ${formatCents(order.refunded_cents)} for ${order.description}.`, "It can take 5–10 business days to appear on your card."],
      cta: { label: "Go to your profile", path: "/profile" },
    },
  });
  await sendEmail({
    userId: order.seller_id,
    template: "refund-seller",
    relatedId: order.id,
    content: {
      subject: `Refunded: ${order.description}`.slice(0, 120),
      lines: [`${order.buyer_name || "A customer"} was refunded for ${order.description}. The amount came back out of your Stripe balance.`],
    },
  });
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

async function bookingParties(bookingId: string) {
  const db = createAdminClient();
  const { data: b } = await db.from("bookings").select("*").eq("id", bookingId).maybeSingle();
  if (!b) return null;
  const { data: v } = await db.from("vendors").select("owner_id, business_name, slug").eq("id", b.vendor_id).single();
  return v ? { b, v } : null;
}

export async function notifyBooking(bookingId: string) {
  const p = await bookingParties(bookingId);
  if (!p) return;
  const { b, v } = p;
  const when = date(b.event_date);
  const key = `${b.id}:${b.status}`;
  switch (b.status) {
    case "requested":
      await sendEmail({
        userId: v.owner_id,
        template: "booking-requested",
        relatedId: key,
        content: {
          subject: `New booking request for ${when}`,
          lines: [`${b.customer_name} asked to book ${b.service_name} on ${when} in ${b.event_city}.`, b.customer_note ? `Their note: "${b.customer_note}"` : "", "Accept or decline on your vendor dashboard."].filter(Boolean),
          cta: { label: "Answer the request", path: "/vendor" },
        },
      });
      break;
    case "accepted":
    case "declined":
      await sendEmail({
        userId: b.customer_id,
        template: `booking-${b.status}`,
        relatedId: key,
        content: {
          subject: `${v.business_name} ${b.status} your booking request`,
          lines: [
            b.status === "accepted"
              ? `${v.business_name} accepted your request for ${when}. The price is ${formatCents(b.price_cents)}, plus Milan's service fee when you pay.`
              : `${v.business_name} can't take your request for ${when}.`,
            b.vendor_note ? `Their note: "${b.vendor_note}"` : "",
          ].filter(Boolean),
          cta: { label: b.status === "accepted" ? "Pay to confirm" : "Find another vendor", path: b.status === "accepted" ? "/profile#bookings" : "/vendors" },
        },
      });
      break;
    case "cancelled":
      for (const userId of [b.customer_id, v.owner_id]) {
        if (userId === b.cancelled_by) continue;
        await sendEmail({
          userId,
          template: "booking-cancelled",
          relatedId: key,
          content: {
            subject: `Booking cancelled: ${b.service_name} on ${when}`,
            lines: [`The booking for ${b.service_name} with ${v.business_name} on ${when} was cancelled.`, b.cancel_reason ? `Reason: "${b.cancel_reason}"` : ""].filter(Boolean),
          },
        });
      }
      break;
    case "completed":
      await sendEmail({
        userId: b.customer_id,
        template: "booking-completed",
        relatedId: key,
        content: {
          subject: `How was ${v.business_name}?`,
          lines: [`${v.business_name} marked your booking on ${when} as completed. If you'd like, leave a review to help other families.`],
          cta: { label: "Leave a review", path: "/profile#bookings" },
        },
      });
      break;
  }
}

// ---------------------------------------------------------------------------
// Admin decisions
// ---------------------------------------------------------------------------

export async function notifyReviewed(kind: "event" | "vendor" | "listing" | "organizer_request", id: string) {
  const db = createAdminClient();
  let owner: string | null = null;
  let name = "";
  let approved = false;
  let note: string | null = null;
  let path = "/profile";
  if (kind === "event") {
    const { data } = await db.from("events").select("organizer_id, title, status, review_note, slug").eq("id", id).maybeSingle();
    if (!data || !["approved", "rejected"].includes(data.status)) return;
    ({ organizer_id: owner, title: name, review_note: note } = data);
    approved = data.status === "approved";
    path = approved ? `/events/${data.slug}` : "/organizer";
  } else if (kind === "vendor") {
    const { data } = await db.from("vendors").select("owner_id, business_name, status, review_note").eq("id", id).maybeSingle();
    if (!data || !["approved", "rejected", "removed"].includes(data.status)) return;
    ({ owner_id: owner, business_name: name, review_note: note } = data);
    approved = data.status === "approved";
    path = "/vendor";
  } else if (kind === "listing") {
    const { data } = await db.from("closet_listings").select("owner_id, title, status, review_note").eq("id", id).maybeSingle();
    if (!data || !["approved", "rejected", "removed"].includes(data.status)) return;
    ({ owner_id: owner, title: name, review_note: note } = data);
    approved = data.status === "approved";
    path = "/closet/mine";
  } else {
    const { data } = await db.from("organizer_requests").select("user_id, organization_name, status").eq("id", id).maybeSingle();
    if (!data || data.status === "pending") return;
    owner = data.user_id;
    name = data.organization_name;
    approved = data.status === "approved";
    path = "/organizer";
  }
  if (!owner) return;
  const what = kind === "organizer_request" ? "organizer request" : kind === "listing" ? "outfit listing" : kind === "vendor" ? "vendor profile" : "event";
  await sendEmail({
    userId: owner,
    template: `reviewed-${kind}`,
    relatedId: `${id}:${approved ? "approved" : "not-approved"}:${note ?? ""}`.slice(0, 200),
    content: {
      subject: approved ? `Approved: ${name}` : `Your ${what} needs changes: ${name}`,
      lines: [approved ? `Good news: your ${what} "${name}" was approved and is live on Milan.` : `Your ${what} "${name}" wasn't approved.`, !approved && note ? `Reason: ${note}` : ""].filter(Boolean),
      cta: { label: approved ? "Take a look" : "Update it", path },
    },
  });
}

// ---------------------------------------------------------------------------
// Festive Closet and event cancellations
// ---------------------------------------------------------------------------

export async function notifyCloset(closetOrderId: string, step: "handed_off" | "deposit_released" | "damage_reported") {
  const { data: co } = await createAdminClient().from("closet_orders").select("*").eq("id", closetOrderId).maybeSingle();
  if (!co) return;
  const lines =
    step === "handed_off"
      ? [
          `${co.listing_title} is on its way to you${co.kind === "rental" ? `, for ${date(co.start_date!)} to ${date(co.end_date!)}` : ""}.`,
          co.kind === "rental" && co.deposit_cents > 0 ? `A ${formatCents(co.deposit_cents)} deposit is now held on your card. It's released when the owner confirms the return.` : "",
        ]
      : step === "deposit_released"
        ? [`The owner confirmed ${co.listing_title} came back. ${co.deposit_cents > 0 ? "Your deposit hold has been released." : ""}`]
        : [`The owner reported damage to ${co.listing_title}. A Milan admin will review it before any of the deposit is kept.`];
  await sendEmail({
    userId: co.buyer_id,
    template: `closet-${step}`,
    relatedId: co.id,
    content: { subject: `${co.listing_title}: ${step === "handed_off" ? "handed over" : step === "deposit_released" ? "return confirmed" : "damage reported"}`, lines: lines.filter(Boolean), cta: { label: "See your order", path: "/profile#rentals" } },
  });
}

export async function notifyEventCancelled(eventId: string) {
  const db = createAdminClient();
  const { data: event } = await db.from("events").select("title, event_date, review_note").eq("id", eventId).maybeSingle();
  if (!event) return;
  const [{ data: rsvps }, { data: tickets }] = await Promise.all([
    db.from("rsvps").select("user_id").eq("event_id", eventId),
    db.from("tickets").select("holder_id").eq("event_id", eventId),
  ]);
  const people = new Set([...(rsvps ?? []).map((r) => r.user_id), ...(tickets ?? []).map((t) => t.holder_id)]);
  for (const userId of people) {
    await sendEmail({
      userId,
      template: "event-cancelled",
      relatedId: eventId,
      content: {
        subject: `Cancelled: ${event.title}`,
        lines: [`${event.title} on ${date(event.event_date)} was cancelled.`, event.review_note ? `From the organizer: "${event.review_note}"` : "", "If you bought tickets through Milan, you're refunded in full automatically."].filter(Boolean),
      },
    });
  }
}

// ---------------------------------------------------------------------------
// Daily reminders (run by the cron job)
// ---------------------------------------------------------------------------

export async function sendReminders() {
  const db = createAdminClient();
  const tomorrow = addDays(todayInSeattle(), 1);
  let sent = 0;
  const remind = async (userId: string, key: string, subject: string, lines: string[], path: string) => {
    const r = await sendEmail({ userId, template: "reminder", relatedId: key, content: { subject, lines, cta: { label: "View details", path } } });
    if (r === "sent" || r === "skipped") sent++;
  };

  const { data: events } = await db.from("events").select("id, slug, title, start_time, venue_name, address").eq("status", "approved").eq("event_date", tomorrow);
  for (const e of events ?? []) {
    const [{ data: going }, { data: tickets }] = await Promise.all([
      db.from("rsvps").select("user_id").eq("event_id", e.id).eq("status", "going"),
      db.from("tickets").select("holder_id").eq("event_id", e.id).eq("status", "valid"),
    ]);
    const people = new Set([...(going ?? []).map((r) => r.user_id), ...(tickets ?? []).map((t) => t.holder_id)]);
    for (const userId of people) {
      await remind(userId, `event:${e.id}`, `Tomorrow: ${e.title}`, [`${e.title} is tomorrow at ${e.start_time.slice(0, 5)}, at ${e.venue_name}, ${e.address}.`], `/events/${e.slug}`);
    }
  }

  const { data: bookings } = await db.from("bookings").select("id, vendor_id, customer_id, service_name, event_city").in("status", ["accepted", "paid"]).eq("event_date", tomorrow);
  for (const b of bookings ?? []) {
    const { data: v } = await db.from("vendors").select("owner_id, business_name").eq("id", b.vendor_id).single();
    await remind(b.customer_id, `booking:${b.id}`, `Tomorrow: ${b.service_name} with ${v?.business_name ?? "your vendor"}`, [`Your booking for ${b.service_name} is tomorrow in ${b.event_city}.`], "/profile#bookings");
    if (v) await remind(v.owner_id, `booking:${b.id}`, `Tomorrow: ${b.service_name}`, [`You have a booking for ${b.service_name} tomorrow in ${b.event_city}.`], "/vendor");
  }

  const [{ data: starting }, { data: due }] = await Promise.all([
    db.from("closet_orders").select("id, buyer_id, seller_id, listing_title, handoff").eq("kind", "rental").eq("status", "paid").eq("start_date", tomorrow),
    db.from("closet_orders").select("id, buyer_id, seller_id, listing_title").eq("kind", "rental").eq("status", "handed_off").eq("end_date", tomorrow),
  ]);
  for (const o of starting ?? []) {
    await remind(o.buyer_id, `closet-start:${o.id}`, `Your rental starts tomorrow: ${o.listing_title}`, [`Your rental of ${o.listing_title} starts tomorrow.`], "/profile#rentals");
    await remind(o.seller_id, `closet-start:${o.id}`, `Hand over tomorrow: ${o.listing_title}`, [`${o.listing_title} is rented starting tomorrow. Mark it ${o.handoff === "shipping" ? "shipped" : "picked up"} when you hand it over.`], "/closet/mine");
  }
  for (const o of due ?? []) {
    await remind(o.buyer_id, `closet-due:${o.id}`, `Due back tomorrow: ${o.listing_title}`, [`Please return ${o.listing_title} tomorrow so the owner can release your deposit.`], "/profile#rentals");
  }
  return { sent, day: tomorrow };
}
