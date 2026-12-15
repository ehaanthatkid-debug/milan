import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EventForm } from "@/components/organizer/EventForm";
import { BackLink } from "@/components/detail/DetailBits";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { todayInSeattle } from "@/lib/events";
import { getCategories, getTraditions, getViewer } from "@/lib/queries";
import { payoutAccount } from "@/lib/payments";
import { paymentsConfigured } from "@/lib/stripe";

export const metadata: Metadata = { title: "Submit an event", robots: { index: false } };

export default async function NewEventPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?next=/organizer/new");
  if (viewer.role === "customer") redirect("/organizer");
  const configured = paymentsConfigured();
  const [categories, traditions, account] = await Promise.all([getCategories(), getTraditions(), configured ? payoutAccount(viewer.id) : null]);

  return (
    <section className="mx-auto max-w-3xl px-4 pt-4 sm:px-6 lg:pt-8">
      <BackLink href="/organizer">Your events</BackLink>
      <Eyebrow className="mt-6">Organizer</Eyebrow>
      <h1 className="font-display mt-3 text-[2.4rem] leading-[1.02] text-ink sm:text-5xl">Submit an event</h1>
      <p className="mt-3 text-ink-soft">Fields marked * are required. An admin reviews it before it goes live.</p>
      <div className="mt-8">
        <EventForm
          userId={viewer.id}
          categories={categories}
          traditions={traditions}
          payments={{ configured, ready: !!account?.charges_enabled }}
          organizerName={viewer.organization_name ?? viewer.display_name}
          today={todayInSeattle()}
        />
      </div>
    </section>
  );
}
