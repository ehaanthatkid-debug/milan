import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/contact/ContactForm";
import { Eyebrow } from "@/components/ui/SectionHeading";
import { getViewer } from "@/lib/queries";

export const metadata: Metadata = { title: "Contact", description: "Questions, problems with a booking or payment, or safety concerns: write to the Milan team." };

export default async function ContactPage() {
  const viewer = await getViewer();
  return (
    <section className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 lg:pt-12">
      <Eyebrow>Contact</Eyebrow>
      <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-5xl">Write to the Milan team</h1>
      <p className="mt-4 text-lg text-ink-soft">
        Questions, a problem with a booking, payment, or rental, or something that doesn&apos;t look right on a listing. For refunds and deposits, see the{" "}
        <Link href="/policies/rentals-refunds" className="font-medium text-maroon underline">
          rental and refund policy
        </Link>{" "}
        first.
      </p>
      <div className="mt-8">
        <ContactForm name={viewer?.display_name ?? ""} email={viewer?.email ?? ""} />
      </div>
      <p className="mt-4 text-sm text-ink-mute">If someone is in danger, call 911 first.</p>
    </section>
  );
}
