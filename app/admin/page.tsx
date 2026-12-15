import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { MarkCheckedButton, OrganizerRequestActions, ReviewEventActions, RoleSelect } from "@/components/admin/AdminActions";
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

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const TABS = [
  { id: "review", label: "Events to review" },
  { id: "requests", label: "Organizer requests" },
  { id: "live", label: "Live events" },
  { id: "people", label: "People" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/admin");
  if (viewer.role !== "admin") notFound();

  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "review";
  const supabase = await createClient();

  const [pendingRes, requestsRes, liveRes, peopleRes, categories] = await Promise.all([
    supabase.from("events").select(EVENT_COLUMNS).eq("status", "pending").order("created_at"),
    supabase.from("organizer_requests").select("*").eq("status", "pending").order("created_at"),
    supabase.from("events").select(EVENT_COLUMNS).eq("status", "approved").gte("event_date", todayInSeattle()).order("event_date"),
    supabase.from("profiles").select("*").order("created_at", { ascending: false }),
    getCategories(),
  ]);
  const pending = (pendingRes.data ?? []) as EventListing[];
  const requests = requestsRes.data ?? [];
  const live = (liveRes.data ?? []) as EventListing[];
  const people = peopleRes.data ?? [];
  const byId = Object.fromEntries(people.map((p) => [p.id, p])) as Record<string, Profile>;
  const cats = categoryMap(categories);
  const counts: Record<Tab, number> = { review: pending.length, requests: requests.length, live: live.length, people: people.length };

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
            <span className={cn("rounded-full px-1.5 text-xs", tab === t.id ? "bg-ivory/20" : "bg-ink/5")}>{counts[t.id]}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-6 space-y-3">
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-ink-mute">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{value}</dd>
    </div>
  );
}
