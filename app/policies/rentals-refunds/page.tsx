import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Rental and refund policy" };

export default function RentalRefundPolicy() {
  return (
    <LegalPage title="Rental and refund policy" updated="December 14, 2026">
      <p>
        How cancellations, refunds, and deposits work on Milan. In every full refund below, Milan&apos;s 6% service fee is refunded too. Refunds go back to the card
        you paid with and usually take 5–10 business days to appear.
      </p>

      <h2>Events Milan only lists</h2>
      <p>
        Milan doesn&apos;t sell tickets for listed events. Tickets bought elsewhere follow the organizer&apos;s own policy. Confirm details with the organizer using the
        event&apos;s official source link.
      </p>

      <h2>Tickets sold through Milan</h2>
      <ul>
        <li>You can cancel for a full refund up to 7 days before the event, from your profile.</li>
        <li>Within 7 days of the event, contact the organizer. They can still refund you from their sales page.</li>
        <li>If the organizer cancels the event, everyone who bought through Milan is refunded in full automatically.</li>
      </ul>

      <h2>Vendor bookings</h2>
      <ul>
        <li>You pay only after the vendor accepts and confirms the price.</li>
        <li>You can cancel a paid booking for a full refund up to 7 days before the event date.</li>
        <li>Within 7 days of the event, contact the vendor. They can cancel and refund you.</li>
        <li>If the vendor cancels, you&apos;re refunded in full.</li>
      </ul>

      <h2>Festive Closet rentals</h2>
      <ul>
        <li>Rentals last up to 4 days. You choose the start date; the outfit can&apos;t be booked by anyone else for those days.</li>
        <li>You pay the rental (plus shipping, if any) and Milan&apos;s fee when you book.</li>
        <li>
          <strong>Deposits are a hold, not a charge.</strong> When the owner hands the outfit over (or ships it), a hold for the deposit is placed on the card you paid
          with. When the owner confirms it came back in good condition, the hold is released and you&apos;re never charged.
        </li>
        <li>Card holds expire after about 7 days, so please return outfits on time. Owners should confirm returns promptly.</li>
        <li>
          If the owner reports damage, a Milan admin reviews it. The admin may keep part or all of the deposit to cover repair or replacement, and releases the rest.
        </li>
        <li>You or the owner can cancel for a full refund until the outfit is handed over. After that, the rental can&apos;t be cancelled.</li>
      </ul>

      <h2>Festive Closet purchases</h2>
      <ul>
        <li>You or the seller can cancel for a full refund until the outfit is handed over or shipped.</li>
        <li>
          After that, sales are final unless the outfit is significantly different from its listing. If so, tell us through the{" "}
          <Link href="/contact" className="font-medium text-maroon underline">
            contact page
          </Link>{" "}
          within 3 days of receiving it.
        </li>
      </ul>

      <h2>Problems</h2>
      <p>
        If something goes wrong with a payment, booking, or rental, use the{" "}
        <Link href="/contact" className="font-medium text-maroon underline">
          contact page
        </Link>{" "}
        and choose &quot;Payment&quot;. Milan admins can issue refunds when the rules above don&apos;t cover a fair outcome.
      </p>
    </LegalPage>
  );
}
