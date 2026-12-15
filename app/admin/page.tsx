import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { DepositDecision, MarkCheckedButton, MarkHandledButton, OrganizerRequestActions, RemoveReviewButton, ReviewEventActions, ReviewListingActions, ReviewVendorActions, RoleSelect } from "@/components/admin/AdminActions";
import { CLOSET_COLUMNS, GARMENT_LABEL, closetPhotos, type ClosetListing } from "@/lib/closet";
import { CATEGORY_LABEL, VENDOR_COLUMNS, vendorAreas, vendorPhotos, type Vendor } from "@/lib/vendors";
import { SampleBadge } from "@/components/cards/EventCard";
import { StatusBadge } from "@/components/organizer/StatusBadge";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { EmptyState } from "@/components/ui/States";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { EVENT_COLUMNS, categoryMap, eventImage, hhmm, isFree, todayInSeattle, type EventListing } from "@/lib/events";
import { getCategories, getViewer } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/supabase/types";
import { cn, formatPrice, formatShortDate, formatTime } from "@/lib/utils";
import { ApiButton } from "@/components/payments/ApiButton";
import { formatCents } from "@/lib/vendors";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "review", label: "Events to review" },
  { id: "requests", label: "Organizer requests" },
  { id: "live", label: "Live events" },
  { id: "vendors", label: "Vendors" },
  { id: "closet", label: "Festive Closet" },
  { id: "reviews", label: "Reviews" },
  { id: "bookings", label: "Bookings" },
  { id: "payments", label: "Payments" },
  { id: "messages", label: "Messages" },
  { id: "emails", label: "Emails" },
  { id: "people", label: "People" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/admin");
  if (viewer.role !== "admin") notFound();

  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "overview";
  const supabase = await createClient();

  const [pendingRes, requestsRes, liveRes, peopleRes, categories, vendorsRes, reviewsRes, ordersRes, closetRes, damageRes, bookingsRes, messagesRes, emailsRes] = await Promise.all([
    supabase.from("events").select(EVENT_COLUMNS).eq("status", "pending").order("created_at"),
    supabase.from("organizer_requests").select("*").eq("status", "pending").order("created_at"),
    supabase.from("events").select(EVENT_COLUMNS).eq("status", "approved").gte("event_date", todayInSeattle()).order("event_date"),
    supabase.from("profiles").select("*").order("created_at", { ascending: false }),
    getCategories(),
    supabase.from("vendors").select(VENDOR_COLUMNS).neq("status", "removed").order("created_at"),
    supabase.from("reviews").select("*").eq("status", "approved").order("created_at", { ascending: false }).limit(100),
    supabase.from("orders").select("*").neq("status", "expired").order("created_at", { ascending: false }).limit(200),
    supabase.from("closet_listings").select(CLOSET_COLUMNS).in("status", ["pending", "approved"]).order("created_at"),
    supabase.from("closet_orders").select("*").eq("status", "returned").not("seller_note", "is", null),
    supabase.from("bookings").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("email_log").select("*").order("created_at", { ascending: false }).limit(200),
  ]);
  const bookings = bookingsRes.data ?? [];
  const messages = messagesRes.data ?? [];
  const emails = emailsRes.data ?? [];
  const closetListings = (closetRes.data ?? []) as ClosetListing[];
  const pendingListings = closetListings.filter((l) => l.status === "pending");
  const liveListings = closetListings.filter((l) => l.status === "approved");
  const damageReports = damageRes.data ?? [];
  const orders = ordersRes.data ?? [];
  const vendors = (vendorsRes.data ?? []) as Vendor[];
  const pendingVendors = vendors.filter((v) => v.status === "pending");
  const liveVendors = vendors.filter((v) => v.status === "approved");
  const reviews = reviewsRes.data ?? [];
  const vendorName = Object.fromEntries(vendors.map((v) => [v.id, v.business_name]));
  const pending = (pendingRes.data ?? []) as EventListing[];
  const requests = requestsRes.data ?? [];
  const live = (liveRes.data ?? []) as EventListing[];
  const people = peopleRes.data ?? [];
  const byId = Object.fromEntries(people.map((p) => [p.id, p])) as Record<string, Profile>;
  const cats = categoryMap(categories);
  const counts: Record<Tab, number> = {
    overview: 0,
    review: pending.length,
    requests: requests.length,
    live: live.length,
    vendors: pendingVendors.length,
    closet: pendingListings.length + damageReports.length,
    reviews: reviews.length,
    bookings: bookings.filter((b) => b.status === "requested").length,
    payments: orders.filter((o) => o.status === "paid").length,
    messages: messages.filter((m) => !m.handled).length,
    emails: 0,
    people: people.length,
  };

  return (
    <section className="mx-auto max-w-[1100px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-12">
      <Eyebrow>Admin</Eyebrow>
      <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">Review and manage</h1>

      <nav className="no-scrollbar -mx-4 mt-8 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Admin sections">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
              tab === t.id ? "border-maroon bg-maroon text-ivory" : "border-sand bg-white/50 text-ink-soft hover:border-maroon/30",
            )}
          >
            {t.label}
            {counts[t.id] > 0 && <span className={cn("rounded-full px-1.5 text-xs", tab === t.id ? "bg-ivory/20" : "bg-ink/5")}>{counts[t.id]}</span>}
          </Link>
        ))}
      </nav>

      <div className="mt-6 space-y-3">
        {tab === "overview" && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Accounts" value={people.length} />
              <Stat label="Live events" value={live.length} />
              <Stat label="Live vendors" value={liveVendors.length} />
              <Stat label="Live outfits" value={liveListings.length} />
              <Stat label="Paid orders" value={orders.filter((o) => o.status === "paid").length} />
              <Stat label="Booking requests open" value={counts.bookings} />
              <Stat label="Unhandled messages" value={counts.messages} />
              <Stat label="Milan fees (paid orders)" value={formatCents(orders.filter((o) => o.status === "paid").reduce((s, o) => s + o.fee_cents, 0))} />
            </div>
            <p className="text-xs text-ink-mute">Counts come straight from the database. Payments are in Stripe test mode, so they aren&apos;t real money.</p>
            <div>
              <h2 className="font-display text-2xl text-ink">Waiting for you</h2>
              <ul className="mt-3 space-y-2 text-ink">
                {[
                  { n: pending.length, label: "events to review", href: "review" },
                  { n: requests.length, label: "organizer requests", href: "requests" },
                  { n: pendingVendors.length, label: "vendor applications", href: "vendors" },
                  { n: pendingListings.length + damageReports.length, label: "outfit listings and damage reports", href: "closet" },
                  { n: counts.messages, label: "unhandled messages", href: "messages" },
                ].map((w) => (
                  <li key={w.href}>
                    <Link href={`/admin?tab=${w.href}`} className="inline-flex items-center gap-2 hover:text-maroon">
                      <span className="grid min-w-8 place-items-center rounded-full bg-maroon-soft px-2 py-0.5 text-sm font-semibold text-maroon">{w.n}</span> {w.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="font-display text-2xl text-ink">Export to CSV</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  ["events", "Events"],
                  ["vendors", "Vendors"],
                  ["closet", "Outfit listings"],
                  ["bookings", "Bookings"],
                  ["orders", "Payments"],
                  ["closet_orders", "Closet orders"],
                  ["people", "People"],
                  ["messages", "Messages"],
                ].map(([k, label]) => (
                  <a key={k} href={`/api/admin/export/${k}`} className="inline-flex h-10 items-center rounded-full border border-sand bg-white px-4 text-sm font-medium text-ink hover:border-maroon/30">
                    {label}.csv
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "bookings" &&
          (bookings.length === 0 ? (
            <EmptyState title="No bookings yet" description="Booking requests between customers and vendors show up here." />
          ) : (
            <div className="overflow-x-auto rounded-3xl border border-sand/80 bg-white/70">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead className="border-b border-sand/80 text-xs tracking-wider text-ink-mute uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Vendor</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Service</th>
                    <th className="px-4 py-3 font-semibold">Price</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand/60">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-ink-soft">{formatShortDate(b.event_date)}</td>
                      <td className="px-4 py-3 text-ink">{vendorName[b.vendor_id] ?? "Vendor"}</td>
                      <td className="px-4 py-3 text-ink-soft">{b.customer_name}</td>
                      <td className="px-4 py-3 text-ink-soft">{b.service_name}</td>
                      <td className="px-4 py-3 text-ink">{b.price_cents ? formatCents(b.price_cents) : "Quote"}</td>
                      <td className="px-4 py-3 text-ink-soft capitalize">{b.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "messages" &&
          (messages.length === 0 ? (
            <EmptyState title="No messages" description="Messages from the contact page show up here." />
          ) : (
            messages.map((m) => (
              <article key={m.id} className={cn("rounded-3xl border bg-white/70 p-5", m.handled ? "border-sand/60 opacity-70" : "border-sand/80")}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-ink">
                    {m.name} · <a href={`mailto:${m.email}`} className="text-maroon hover:underline">{m.email}</a>
                  </p>
                  <span className="text-xs text-ink-mute">
                    {m.topic} · {formatShortDate(m.created_at.slice(0, 10))}
                  </span>
                </div>
                <p className="mt-2 text-sm whitespace-pre-line text-ink-soft">{m.message}</p>
                <div className="mt-3">
                  <MarkHandledButton messageId={m.id} handled={m.handled} />
                </div>
              </article>
            ))
          ))}

        {tab === "emails" &&
          (emails.length === 0 ? (
            <EmptyState title="No emails yet" description="Every transactional email Milan sends (or skips, before Resend is set up) is logged here." />
          ) : (
            <div className="overflow-x-auto rounded-3xl border border-sand/80 bg-white/70">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="border-b border-sand/80 text-xs tracking-wider text-ink-mute uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">When</th>
                    <th className="px-4 py-3 font-semibold">To</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Subject</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand/60">
                  {emails.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-ink-soft">{new Date(e.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
                      <td className="px-4 py-3 text-ink-soft">{(e.to_user_id && byId[e.to_user_id]?.email) ?? "—"}</td>
                      <td className="px-4 py-3 text-ink-soft">{e.template}</td>
                      <td className="max-w-[18rem] truncate px-4 py-3 text-ink">{e.subject}</td>
                      <td className="px-4 py-3 text-ink-soft">{e.status === "skipped" ? "skipped (Resend not set up)" : e.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "review" &&
          (pending.length === 0 ? (
            <EmptyState title="Nothing to review" description="New and edited events show up here until you approve or reject them." />
          ) : (
            pending.map((e) => {
              const by = e.organizer_id ? byId[e.organizer_id] : undefined;
              return (
                <article key={e.id} className="rounded-3xl border border-sand/80 bg-white/70 p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row">
                    <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-2xl bg-ivory-200 sm:w-56">
                      <Image src={eventImage(e)} alt="" fill sizes="(min-width: 640px) 224px, 100vw" className="object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold tracking-[0.12em] text-gold-deep uppercase">
                        {cats[e.category_id]?.name} · {formatShortDate(e.event_date)} · {formatTime(hhmm(e.start_time))}
                        {e.end_time ? `–${formatTime(hhmm(e.end_time))}` : ""}
                      </p>
                      <h2 className="font-display mt-1 text-2xl text-ink">{e.title}</h2>
                      {e.summary && <p className="mt-1 text-ink-soft">{e.summary}</p>}
                      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                        <Row label="Where" value={`${e.venue_name}, ${e.address}`} />
                        <Row label="Price" value={isFree(e) ? "Free" : `From ${formatPrice(Number(e.price))}`} />
                        <Row label="Listed as" value={e.organizer_name} />
                        <Row label="Submitted by" value={by ? `${by.display_name || "No name"} (${by.email ?? "no email"})` : "Unknown"} />
                        {e.ticket_url && <Row label="Ticket link" value={e.ticket_url} />}
                        <Row label="Age guidance" value={e.age_note || e.age_group} />
                      </dl>
                    </div>
                  </div>
                  {e.description && (
                    <details className="mt-3 text-sm text-ink-soft">
                      <summary className="cursor-pointer font-medium text-ink">Full description</summary>
                      <p className="mt-2 whitespace-pre-line">{e.description}</p>
                    </details>
                  )}
                  {e.source_url && (
                    <a
                      href={e.source_url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="mt-3 flex items-center gap-2 rounded-2xl border border-leaf/30 bg-leaf-soft px-4 py-3 text-sm text-leaf hover:underline"
                    >
                      <ExternalLink className="size-4 shrink-0" /> Check it against the official source: <span className="truncate">{e.source_url}</span>
                    </a>
                  )}
                  <div className="mt-4 flex flex-col gap-3 border-t border-sand/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <ReviewEventActions eventId={e.id} />
                    <Link href={`/events/${e.slug}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-maroon hover:underline">
                      Preview the page <ExternalLink className="size-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })
          ))}

        {tab === "requests" &&
          (requests.length === 0 ? (
            <EmptyState title="No requests" description="When someone asks to become an organizer, it shows up here." />
          ) : (
            requests.map((r) => {
              const by = byId[r.user_id];
              return (
                <article key={r.id} className="rounded-3xl border border-sand/80 bg-white/70 p-5">
                  <div className="flex items-start gap-3">
                    <UserAvatar name={by?.display_name || "?"} photo={by?.avatar_url} size={44} />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-display text-2xl text-ink">{r.organization_name}</h2>
                      <p className="text-sm text-ink-mute">
                        {by?.display_name || "No name"} · {by?.email ?? "no email"} · asked {formatShortDate(r.created_at.slice(0, 10))}
                      </p>
                      {r.website && (
                        <a href={r.website} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex items-center gap-1 text-sm text-maroon hover:underline">
                          {r.website} <ExternalLink className="size-3.5" />
                        </a>
                      )}
                      {r.about && <p className="mt-2 whitespace-pre-line text-ink-soft">{r.about}</p>}
                    </div>
                  </div>
                  <div className="mt-4 border-t border-sand/70 pt-4">
                    <OrganizerRequestActions requestId={r.id} />
                  </div>
                </article>
              );
            })
          ))}

        {tab === "live" &&
          (live.length === 0 ? (
            <EmptyState title="No live events" description="Approved upcoming events show up here." />
          ) : (
            live.map((e) => (
              <article key={e.id} className="flex flex-col gap-3 rounded-3xl border border-sand/80 bg-white/70 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={e.status} />
                    {e.is_sample && <SampleBadge />}
                    <span className="text-sm text-ink-mute">
                      {formatShortDate(e.event_date)}
                      {e.checked_on ? ` · checked ${formatShortDate(e.checked_on)}` : " · not checked yet"}
                    </span>
                  </div>
                  <Link href={`/events/${e.slug}`} className="font-display mt-1 block truncate text-xl text-ink hover:text-maroon">
                    {e.title}
                  </Link>
                  <p className="truncate text-sm text-ink-soft">
                    {e.organizer_name} · {e.venue_name}, {e.city}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col gap-2 sm:w-[22rem]">
                  {!e.is_sample && <MarkCheckedButton eventId={e.id} />}
                  <ReviewEventActions eventId={e.id} live />
                </div>
              </article>
            ))
          ))}

        {tab === "vendors" && (
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-2xl text-ink">Waiting for review</h2>
              <div className="mt-3 space-y-3">
                {pendingVendors.length === 0 ? (
                  <p className="text-ink-soft">No vendor applications waiting.</p>
                ) : (
                  pendingVendors.map((v) => {
                    const owner = byId[v.owner_id];
                    const pics = vendorPhotos(v);
                    return (
                      <article key={v.id} className="rounded-3xl border border-sand/80 bg-white/70 p-5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-display text-2xl text-ink">{v.business_name}</h3>
                          <span className="text-sm text-ink-mute">{CATEGORY_LABEL[v.category]} · {vendorAreas(v).join(", ")}</span>
                        </div>
                        {v.tagline && <p className="mt-1 text-ink-soft">{v.tagline}</p>}
                        <p className="mt-1 text-sm text-ink-mute">
                          Applied by {owner?.display_name || "no name"} ({owner?.email ?? "no email"})
                        </p>
                        {v.description && <p className="mt-3 text-sm whitespace-pre-line text-ink-soft">{v.description}</p>}
                        <div className="mt-3 flex flex-wrap gap-3 text-sm">
                          {v.instagram_url && <a href={v.instagram_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-maroon hover:underline">Instagram <ExternalLink className="size-3.5" /></a>}
                          {v.website_url && <a href={v.website_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-maroon hover:underline">Website <ExternalLink className="size-3.5" /></a>}
                          <Link href={`/vendors/${v.slug}`} className="inline-flex items-center gap-1 text-maroon hover:underline">Preview the profile <ExternalLink className="size-3.5" /></Link>
                        </div>
                        {pics.length > 0 && (
                          <div className="mt-3 flex gap-2 overflow-x-auto">
                            {pics.map((src) => (
                              <div key={src} className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-ivory-200">
                                <Image src={src} alt="" fill sizes="96px" className="object-cover" />
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="mt-4 border-t border-sand/70 pt-4">
                          <ReviewVendorActions vendorId={v.id} />
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
            <div>
              <h2 className="font-display text-2xl text-ink">Live vendors</h2>
              <div className="mt-3 space-y-3">
                {liveVendors.length === 0 ? (
                  <p className="text-ink-soft">No live vendors yet.</p>
                ) : (
                  liveVendors.map((v) => (
                    <article key={v.id} className="flex flex-col gap-3 rounded-3xl border border-sand/80 bg-white/70 p-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <Link href={`/vendors/${v.slug}`} className="font-display block truncate text-xl text-ink hover:text-maroon">
                          {v.business_name}
                        </Link>
                        <p className="truncate text-sm text-ink-soft">{CATEGORY_LABEL[v.category]} · {v.base_city}</p>
                      </div>
                      <div className="shrink-0 sm:w-[22rem]">
                        <ReviewVendorActions vendorId={v.id} live />
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "closet" && (
          <div className="space-y-8">
            {damageReports.length > 0 && (
              <div>
                <h2 className="font-display text-2xl text-ink">Damage reports</h2>
                <div className="mt-3 space-y-3">
                  {damageReports.map((o) => (
                    <article key={o.id} className="rounded-3xl border border-danger/25 bg-white/70 p-5">
                      <p className="font-display text-xl text-ink">{o.listing_title}</p>
                      <p className="text-sm text-ink-soft">
                        Rented by {o.buyer_name} · deposit {formatCents(o.deposit_cents)} ({o.deposit_status})
                      </p>
                      <p className="mt-2 text-sm text-ink">Owner says: {o.seller_note}</p>
                      <div className="mt-3">
                        {o.deposit_status === "held" ? <DepositDecision orderId={o.id} depositCents={o.deposit_cents} /> : <p className="text-sm text-ink-mute">The hold is no longer active ({o.deposit_status}).</p>}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
            <div>
              <h2 className="font-display text-2xl text-ink">Listings waiting for review</h2>
              <div className="mt-3 space-y-3">
                {pendingListings.length === 0 ? (
                  <p className="text-ink-soft">No outfits waiting.</p>
                ) : (
                  pendingListings.map((l) => {
                    const owner = byId[l.owner_id];
                    return (
                      <article key={l.id} className="rounded-3xl border border-sand/80 bg-white/70 p-5">
                        <div className="flex gap-4">
                          <div className="flex gap-2 overflow-x-auto">
                            {closetPhotos(l).slice(0, 3).map((src) => (
                              <div key={src} className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl bg-ivory-200">
                                <Image src={src} alt="" fill sizes="80px" className="object-cover" />
                              </div>
                            ))}
                          </div>
                          <div className="min-w-0">
                            <p className="font-display text-xl text-ink">{l.title}</p>
                            <p className="text-sm text-ink-soft">
                              {GARMENT_LABEL[l.garment_type]} · size {l.size_label} · {l.city}
                              {l.rent_price_cents ? ` · rent ${formatCents(l.rent_price_cents)}/${l.rental_days}d, deposit ${formatCents(l.deposit_cents)}` : ""}
                              {l.sale_price_cents ? ` · sell ${formatCents(l.sale_price_cents)}` : ""}
                            </p>
                            <p className="text-sm text-ink-mute">
                              Listed by {owner?.display_name || "no name"} ({owner?.email ?? "no email"})
                            </p>
                            {l.description && <p className="mt-2 text-sm text-ink-soft">{l.description}</p>}
                          </div>
                        </div>
                        <div className="mt-4 border-t border-sand/70 pt-4">
                          <ReviewListingActions listingId={l.id} />
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
            <div>
              <h2 className="font-display text-2xl text-ink">Live listings</h2>
              <div className="mt-3 space-y-3">
                {liveListings.length === 0 ? (
                  <p className="text-ink-soft">No live outfits yet.</p>
                ) : (
                  liveListings.map((l) => (
                    <article key={l.id} className="flex flex-col gap-3 rounded-3xl border border-sand/80 bg-white/70 p-4 sm:flex-row sm:items-center">
                      <Link href={`/closet/${l.slug}`} className="font-display min-w-0 flex-1 truncate text-lg text-ink hover:text-maroon">
                        {l.title}
                      </Link>
                      <div className="shrink-0 sm:w-[22rem]">
                        <ReviewListingActions listingId={l.id} live />
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "reviews" &&
          (reviews.length === 0 ? (
            <EmptyState title="No reviews yet" description="Reviews from customers with completed bookings show up here." />
          ) : (
            reviews.map((r) => (
              <article key={r.id} className="flex flex-col gap-3 rounded-3xl border border-sand/80 bg-white/70 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {"★".repeat(r.rating)} <span className="text-ink-mute">for {vendorName[r.vendor_id] ?? "a vendor"} by {r.author_name}</span>
                  </p>
                  {r.body && <p className="mt-1 text-sm whitespace-pre-line text-ink-soft">{r.body}</p>}
                </div>
                <RemoveReviewButton reviewId={r.id} />
              </article>
            ))
          ))}

        {tab === "payments" &&
          (orders.length === 0 ? (
            <EmptyState title="No payments yet" description="Ticket, booking, and Festive Closet payments show up here. Stripe is in test mode." />
          ) : (
            <div className="overflow-x-auto rounded-3xl border border-sand/80 bg-white/70">
              <table className="w-full min-w-[46rem] text-left text-sm">
                <thead className="border-b border-sand/80 text-xs tracking-wider text-ink-mute uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">When</th>
                    <th className="px-4 py-3 font-semibold">What</th>
                    <th className="px-4 py-3 font-semibold">Buyer</th>
                    <th className="px-4 py-3 font-semibold">Total</th>
                    <th className="px-4 py-3 font-semibold">Milan fee</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand/60">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-ink-soft">{formatShortDate(o.created_at.slice(0, 10))}</td>
                      <td className="max-w-[18rem] px-4 py-3 text-ink">
                        <span className="mr-1 rounded-full bg-ink/[0.06] px-2 py-0.5 text-xs capitalize text-ink-soft">{o.kind}</span> {o.description}
                      </td>
                      <td className="px-4 py-3 text-ink-soft">{o.buyer_name || byId[o.buyer_id]?.email}</td>
                      <td className="px-4 py-3 text-ink">{formatCents(o.total_cents)}</td>
                      <td className="px-4 py-3 text-ink-soft">{formatCents(o.fee_cents)}</td>
                      <td className="px-4 py-3 text-ink-soft">
                        {o.status.replace("_", " ")}
                        {o.refunded_cents > 0 && ` (${formatCents(o.refunded_cents)})`}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {(o.status === "paid" || o.status === "partially_refunded") && (
                          <ApiButton endpoint={`/api/orders/${o.id}/refund`} variant="quiet" className="h-9" confirm="Refund this order in full, including Milan's fee?">
                            Refund
                          </ApiButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "people" && (
          <div className="overflow-hidden rounded-3xl border border-sand/80 bg-white/70">
            <ul className="divide-y divide-sand/70">
              {people.map((p) => (
                <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <UserAvatar name={p.display_name || p.email || "?"} photo={p.avatar_url} size={40} />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">
                        {p.display_name || "No name"}
                        {p.id === viewer.id && <span className="text-ink-mute"> (you)</span>}
                      </p>
                      <p className="truncate text-sm text-ink-mute">
                        {p.email ?? "no email"}
                        {p.organization_name ? ` · ${p.organization_name}` : ""} · joined {formatShortDate(p.created_at.slice(0, 10))}
                      </p>
                    </div>
                  </div>
                  <RoleSelect userId={p.id} role={p.role} name={p.display_name || p.email || "this person"} disabled={p.id === viewer.id} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-sand/80 bg-white/70 p-4">
      <p className="text-xs font-semibold tracking-wider text-ink-mute uppercase">{label}</p>
      <p className="font-display mt-1 text-2xl text-ink">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-ink-mute">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{value}</dd>
    </div>
  );
}
