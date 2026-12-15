import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EventForm } from "@/components/organizer/EventForm";
import { StatusBadge } from "@/components/organizer/StatusBadge";
import { BackLink } from "@/components/detail/DetailBits";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { EVENT_COLUMNS, todayInSeattle, type EventListing } from "@/lib/events";
import { getCategories, getTraditions, getViewer } from "@/lib/queries";
import { payoutAccount } from "@/lib/payments";
import { paymentsConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit event", robots: { index: false } };

export default async function EditEventPage({ params }: PageProps<"/organizer/events/[id]/edit">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/sign-in?next=/organizer/events/${id}/edit`);

  const supabase = await createClient();
  const { data } = await supabase.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle();
  const event = data as EventListing | null;
  const allowed = event && !event.is_sample && (event.organizer_id === viewer.id || viewer.role === "admin");
  if (!event || !allowed) notFound();
  const configured = paymentsConfigured();
  const [categories, traditions, account] = await Promise.all([getCategories(), getTraditions(), configured ? payoutAccount(viewer.id) : null]);

  return (
    <section className="mx-auto max-w-3xl px-4 pt-4 sm:px-6 lg:pt-8">
      <BackLink href={viewer.role === "admin" && event.organizer_id !== viewer.id ? "/admin" : "/organizer"}>Back</BackLink>
      <Eyebrow className="mt-6">Edit event</Eyebrow>
      <h1 className="font-display mt-3 text-[2.4rem] leading-[1.02] text-ink sm:text-5xl">{event.title}</h1>
      <div className="mt-3">
        <StatusBadge status={event.status} />
      </div>
      <div className="mt-8">
        <EventForm
          userId={viewer.id}
          categories={categories}
          traditions={traditions}
          payments={{ configured, ready: !!account?.charges_enabled }}
          organizerName={event.organizer_name}
          today={todayInSeattle()}
          event={event}
          editorIsAdmin={viewer.role === "admin"}
        />
      </div>
    </section>
  );
}
