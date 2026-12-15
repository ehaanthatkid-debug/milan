import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock3, ExternalLink, Inbox, Landmark, XCircle } from "lucide-react";
import { payoutAccount } from "@/lib/payments";
import { paymentsConfigured } from "@/lib/stripe";
import { AvailabilityEditor } from "@/components/vendors/AvailabilityEditor";
import { VendorBookingCard, type Contacts } from "@/components/vendors/BookingCards";
import { ServicesEditor } from "@/components/vendors/ServicesEditor";
import { VendorForm } from "@/components/vendors/VendorForm";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { EmptyState } from "@/components/ui/States";
import { todayInSeattle } from "@/lib/events";
import { getBlockedDates, getMyVendor, getServices, getViewer } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { Booking } from "@/lib/vendors";

export const metadata: Metadata = { title: "Vendor dashboard", robots: { index: false } };

const TABS = [
  { id: "requests", label: "Booking requests" },
  { id: "profile", label: "Profile" },
  { id: "services", label: "Services and prices" },
  { id: "availability", label: "Availability" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function VendorDashboard({ searchParams }: PageProps<"/vendor">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/vendor");
  const vendor = await getMyVendor(viewer);
  const sp = await searchParams;

  if (!vendor) {
    return (
      <section className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 lg:pt-12">
        <Eyebrow>List with Milan</Eyebrow>
        <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">
          Apply as a <em className="text-maroon">vendor</em>
        </h1>
        <p className="mt-4 text-lg text-ink-soft">
          Caterers, DJs, dhol players, mehndi and makeup artists, decorators, photographers, planners, and boutiques. Listing is free. An admin
          reviews every application before it&apos;s public.
        </p>
        <div className="mt-8">
          <VendorForm userId={viewer.id} />
        </div>
      </section>
    );
  }

  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : vendor.status === "approved" ? "requests" : "profile";
  const supabase = await createClient();
  const today = todayInSeattle();
  const [services, blocked, { data: bookingRows }] = await Promise.all([
    getServices([vendor.id]),
    getBlockedDates([vendor.id]),
    supabase.from("bookings").select("*").eq("vendor_id", vendor.id).order("event_date"),
  ]);
  const bookings = (bookingRows ?? []) as Booking[];
  const paymentsOn = paymentsConfigured();
  const payoutsReady = paymentsOn ? !!(await payoutAccount(viewer.id))?.charges_enabled : false;
  const contacts: Record<string, Contacts> = {};
  await Promise.all(
    bookings
      .filter((b) => ["accepted", "paid", "completed"].includes(b.status))
      .map(async (b) => {
        const { data } = await supabase.rpc("booking_contacts", { target_booking: b.id });
        contacts[b.id] = data?.[0] ?? null;
      }),
  );
  const open = bookings.filter((b) => b.status === "requested");
  const upcoming = bookings.filter((b) => ["accepted", "paid"].includes(b.status));
  const past = bookings.filter((b) => !["requested", "accepted", "paid"].includes(b.status)).reverse();

  return (
    <section className="mx-auto max-w-[1100px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Eyebrow>Vendor dashboard</Eyebrow>
          <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">{vendor.business_name}</h1>
        </div>
        {vendor.status === "approved" && (
          <Link href={`/vendors/${vendor.slug}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-maroon hover:underline">
            View your public profile <ExternalLink className="size-3.5" />
          </Link>
        )}
      </div>

      <StatusBanner status={vendor.status} note={vendor.review_note} saved={!!sp.saved} />
      {paymentsOn && !payoutsReady && (
        <p className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-gold/40 bg-saffron-soft px-4 py-3 text-sm text-maroon-ink">
          <Landmark className="size-4 shrink-0" /> Customers can&apos;t pay you until you set up payouts.
          <Link href="/payouts" className="font-semibold underline">
            Set up payouts
          </Link>
        </p>
      )}

      <nav className="no-scrollbar -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Vendor sections">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/vendor?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
              tab === t.id ? "border-maroon bg-maroon text-ivory" : "border-sand bg-white/50 text-ink-soft hover:border-maroon/30",
            )}
          >
            {t.label}
            {t.id === "requests" && open.length > 0 && <span className={cn("rounded-full px-1.5 text-xs", tab === t.id ? "bg-ivory/20" : "bg-maroon text-ivory")}>{open.length}</span>}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "requests" && (
          <div className="space-y-8">
            {bookings.length === 0 && (
              <EmptyState
                icon={<Inbox className="size-7" strokeWidth={1.6} />}
                title="No booking requests yet"
                description={vendor.status === "approved" ? "Requests from customers show up here. We'll email you when one arrives." : "Once your profile is approved, customers can send requests."}
              />
            )}
            {open.length > 0 && <Group title="Waiting for your answer" items={open} contacts={contacts} today={today} />}
            {upcoming.length > 0 && <Group title="Upcoming" items={upcoming} contacts={contacts} today={today} />}
            {past.length > 0 && <Group title="Past and closed" items={past} contacts={contacts} today={today} />}
          </div>
        )}
        {tab === "profile" && <VendorForm userId={viewer.id} vendor={vendor} />}
        {tab === "services" && (
          <div className="max-w-2xl">
            <p className="mb-4 text-sm text-ink-soft">Prices show on your profile right away. Customers see an estimate; you confirm the final price when you accept.</p>
            <ServicesEditor vendorId={vendor.id} services={services} />
          </div>
        )}
        {tab === "availability" && (
          <>
            <p className="mb-4 text-sm text-ink-soft">Customers can&apos;t request days you mark unavailable.</p>
            <AvailabilityEditor vendorId={vendor.id} blocked={blocked.map((b) => b.day)} today={today} />
          </>
        )}
      </div>
    </section>
  );
}

function Group({ title, items, contacts, today }: { title: string; items: Booking[]; contacts: Record<string, Contacts>; today: string }) {
  return (
    <div>
      <h2 className="font-display text-2xl text-ink">{title}</h2>
      <div className="mt-3 space-y-3">
        {items.map((b) => (
          <VendorBookingCard key={b.id} booking={b} contacts={contacts[b.id] ?? null} today={today} />
        ))}
      </div>
    </div>
  );
}

function StatusBanner({ status, note, saved }: { status: string; note: string | null; saved: boolean }) {
  if (status === "approved") {
    return saved ? (
      <p className="mt-6 flex items-center gap-2 rounded-2xl border border-leaf/30 bg-leaf-soft px-4 py-3 text-sm text-leaf">
        <CheckCircle2 className="size-4" /> Saved.
      </p>
    ) : null;
  }
  if (status === "pending") {
    return (
      <p className="mt-6 flex items-start gap-2 rounded-2xl border border-gold/40 bg-saffron-soft px-4 py-3 text-sm text-maroon-ink">
        <Clock3 className="mt-0.5 size-4 shrink-0" />
        {saved ? "Sent for review. " : ""}An admin is reviewing your profile. Add your services, prices, and availability while you wait.
      </p>
    );
  }
  return (
    <p className="mt-6 flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger/[0.06] px-4 py-3 text-sm text-danger">
      <XCircle className="mt-0.5 size-4 shrink-0" />
      {status === "removed" ? "Milan removed this profile." : "Your profile wasn't approved."} {note ? `Reason: ${note}` : ""}
      {status === "rejected" && " Update your profile to send it for review again."}
    </p>
  );
}
