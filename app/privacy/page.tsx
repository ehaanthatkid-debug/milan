import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 14, 2026">
      <p>This explains what information Milan collects, why, who sees it, and the choices you have.</p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your name, email, city, and, if you use Google sign-in, your Google profile name and photo.
        </li>
        <li>
          <strong>What you do on Milan:</strong> RSVPs, organizers you follow, events, vendor profiles, and outfits you list, booking requests and notes, reviews,
          and orders.
        </li>
        <li>
          <strong>Payments:</strong> Stripe handles card details. Milan stores what was bought, the amounts, and Stripe&apos;s reference numbers, never your full card
          number. Sellers give Stripe their identity and bank details directly.
        </li>
        <li>
          <strong>Addresses you choose to share:</strong> event addresses for bookings and shipping addresses for Festive Closet orders.
        </li>
        <li>
          <strong>Messages to us</strong> through the contact page.
        </li>
      </ul>

      <h2>Who sees what</h2>
      <ul>
        <li>Approved listings (events, organizer pages, vendor profiles, outfits) and reviews are public. Reviews show your first name and last initial.</li>
        <li>RSVP counts are public; who RSVP&apos;d isn&apos;t. Who you follow is private.</li>
        <li>Organizers see buyers&apos; names for tickets sold through Milan, for their door list.</li>
        <li>Vendors see your name, booking details, and event address. Once a vendor accepts, you each see the other&apos;s email.</li>
        <li>Festive Closet owners see the buyer&apos;s name and, for shipped orders, the shipping address.</li>
        <li>Milan admins can see account and listing details to review listings, handle problems, and keep people safe.</li>
      </ul>

      <h2>Companies that help run Milan</h2>
      <ul>
        <li>Supabase stores the database, sign-in, and photos.</li>
        <li>Vercel hosts the website.</li>
        <li>Stripe processes payments and payouts.</li>
        <li>Resend sends transactional emails.</li>
        <li>OpenStreetMap shows maps and looks up venue addresses that organizers enter.</li>
        <li>Google, if you choose to sign in with Google.</li>
      </ul>
      <p>We don&apos;t sell your information, and we don&apos;t use it for advertising.</p>

      <h2>Emails</h2>
      <p>
        We only email you about your own activity: signing up, bookings, payments, receipts, refunds, and reminders for things you&apos;ve signed up for. Milan
        doesn&apos;t send marketing email.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>You can edit your name and city on your profile, and remove RSVPs and follows at any time.</li>
        <li>
          To see, correct, or delete your information, or close your account, use the{" "}
          <Link href="/contact" className="font-medium text-maroon underline">
            contact page
          </Link>
          . We keep payment records as long as the law requires.
        </li>
      </ul>

      <h2>Children</h2>
      <p>Milan isn&apos;t for children under 13, and we don&apos;t knowingly collect their information. Kids&apos; events are listed for parents and guardians.</p>

      <h2>Security</h2>
      <p>Access to data is limited by account role and enforced in the database. No system is perfectly secure, so please use a strong, unique password.</p>

      <h2>Changes</h2>
      <p>We&apos;ll update this page if our practices change, and tell account holders about significant changes.</p>
    </LegalPage>
  );
}
