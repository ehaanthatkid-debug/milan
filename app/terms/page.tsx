import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 14, 2026">
      <p>
        These terms explain the rules for using Milan, a website where people in the Seattle area find South Asian events, book vendors, and rent or buy festive
        wear. By creating an account or using Milan, you agree to them.
      </p>

      <h2>What Milan is</h2>
      <p>
        Milan is a marketplace. Organizers list events, vendors list services, and people list outfits. <strong>Milan is not the organizer, vendor, or seller</strong>{" "}
        of anything listed. Each listing is the responsibility of the person who posted it. We review listings before they go live, but we can&apos;t guarantee
        every detail is accurate. For events, check the official source link and confirm details with the organizer.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be at least 13 years old to use Milan. If you&apos;re under 18, you need a parent or guardian&apos;s permission.</li>
        <li>To receive payments (as an organizer, vendor, or seller), you must be at least 18 and complete Stripe&apos;s identity checks.</li>
        <li>Keep your login safe. You&apos;re responsible for what happens on your account.</li>
        <li>Give accurate information. Don&apos;t pretend to be someone else or a business you don&apos;t represent.</li>
      </ul>

      <h2>Listings</h2>
      <ul>
        <li>Only list events, services, and outfits you have the right to offer, with honest descriptions, prices, and photos you&apos;re allowed to use.</li>
        <li>Events must include an official source link where people can confirm the details.</li>
        <li>Admins approve organizers, vendors, events, and outfit listings, and can reject or remove any listing that breaks these terms.</li>
        <li>No illegal items or services, hateful or harassing content, spam, or misleading listings.</li>
      </ul>

      <h2>Bookings, tickets, and rentals</h2>
      <p>
        A booking is an agreement between you and the vendor; a rental or sale is between you and the person who listed the outfit; tickets sold through Milan are
        for the organizer&apos;s event. Milan has no chat or messaging between users. Once a vendor accepts a booking, each side can see the other&apos;s name and email to
        confirm details. Treat that information with respect and use it only for that booking.
      </p>

      <h2>Payments and fees</h2>
      <ul>
        <li>Payments are processed by Stripe. Milan never sees or stores your full card number.</li>
        <li>Buyers pay the listed price plus Milan&apos;s 6% service fee, shown before you pay. The listed price goes to the organizer, vendor, or seller.</li>
        <li>
          Cancellations, refunds, and deposits follow our{" "}
          <Link href="/policies/rentals-refunds" className="font-medium text-maroon underline">
            Rental and refund policy
          </Link>
          .
        </li>
        <li>Sellers are responsible for any taxes on what they sell.</li>
      </ul>

      <h2>Reviews</h2>
      <p>Only customers with a completed booking can review a vendor. Reviews must be honest and about your own experience. We remove reviews that break these terms.</p>

      <h2>Ending your account</h2>
      <p>
        You can ask us to close your account at any time through the{" "}
        <Link href="/contact" className="font-medium text-maroon underline">
          contact page
        </Link>
        . We can suspend or close accounts that break these terms. Payments already made follow the refund policy.
      </p>

      <h2>Limits of responsibility</h2>
      <p>
        Milan is provided as is. To the extent the law allows, Milan isn&apos;t responsible for events, services, or outfits provided by others, or for losses that come
        from using the site. Nothing here limits rights you have under the law.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. If the changes are significant, we&apos;ll tell account holders before they take effect.</p>

      <h2>Contact</h2>
      <p>
        Questions? Use the{" "}
        <Link href="/contact" className="font-medium text-maroon underline">
          contact page
        </Link>
        .
      </p>
    </LegalPage>
  );
}
