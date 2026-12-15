# Milan

**Milan** (मिलन · ملن · ਮਿਲਨ · মিলন — "coming together") is a mobile-friendly site for South Asian events, vendors, and festive wear in Seattle and the Eastside, for every tradition in the community.

This branch (`real-site`) is the working version. The original investor demo, with made-up sample data, is on `main` at https://ehaanthatkid-debug.github.io/milan/.

**To put it online, follow [SETUP.md](SETUP.md).**

## What it does

**Events**
- Organizers apply once; admins approve them. Organizers submit events with a title, date, time, venue, map pin, price, category, tradition, age guidance, photo, and official source link.
- Admins check each event against its source before approving. Approval sets a "checked on" date, and edits send the event back to review.
- **Events page:**
  - search
  - filters for category, tradition, city, date range, price, and age
  - quick searches: This weekend, Next 30 days, Free events
  - grid, list, map, and calendar views
- **Event pages:** map link and directions, add to calendar (Google, Apple, Outlook), free Going / Interested RSVP, follow the organizer, the official source with its checked-on date, and the notice "Milan doesn't sell tickets for listed events. Confirm details with the organizer."
- Organizers can sell tickets through Milan instead: ticket types and capacity, a door list, refunds, and cancelling the event with automatic refunds.

**Vendors**
- Categories: catering, DJ, dhol, mehndi, makeup, decorator, photographer, planner, and boutique.
- Profiles have services and prices, photos, an Instagram link, service areas, and availability. Admins approve each one.
- **Directory filters:** category, area, price, available date, and has reviews.
- **Booking requests:** the customer sends one note, and the vendor accepts (with a final price) or declines with one note. There's no chat. Once accepted, both sides see each other's email.
- Customers pay to confirm. Vendors mark the booking completed after the event.
- Reviews are accepted only from the customer of a completed booking, and the database enforces this.

**Payments** (Stripe Connect Express, test mode only)
- Sellers onboard to Stripe Express. Buyers pay the price plus a 6% Milan service fee on Stripe Checkout, so Milan never sees card numbers. The price goes to the seller's account.
- Webhooks are the only source of truth for paid and refunded orders.
- Refunds: buyers can cancel tickets and paid bookings up to 7 days out; sellers and admins can refund at any time.
- The code refuses any non-test Stripe key.

**Festive Closet**
- List lehengas, sarees, sherwanis, kurtas, anarkalis, and kids' wear to rent (up to 4 days), sell, or both. Admins approve each listing.
- Renters pick dates (overlapping rentals are refused) and pay the rental plus the fee.
- The deposit is a card hold placed at handoff and released when the owner confirms the return. Damage reports go to an admin, who can keep part or all of the deposit.
- Status: requested, paid, shipped or picked up, returned, deposit released.

**Emails, admin, pages**
- **Transactional email** through Resend, to account holders only: welcome, booking updates, receipts, refunds, admin decisions, Closet steps, event cancellations, and daily reminders (Vercel Cron). Every email is logged.
- **Admin dashboard:** overview, approvals for every listing type, removals, bookings, payments and refunds, damage decisions, the contact inbox, the email log, roles, and CSV export.
- **Pages:** Home, Events, Vendors, Closet, Calendar, About, Contact, Terms, Privacy, and Rental and refund policy. The legal pages are plain-English drafts marked "needs lawyer review" and are linked at sign-up and in the footer.

## Sample data

The only sample data is 11 events, each labeled "Sample". There are no sample vendors, outfits, reviews, sales, or users. To remove the sample events:

```sql
delete from public.events where is_sample;
```

## How it's built

Next.js (App Router) · TypeScript · Tailwind CSS · Supabase (Postgres, Auth, Storage, row-level security) · Stripe Connect · Resend · Vercel · Leaflet with OpenStreetMap.

| Where | What |
| --- | --- |
| `supabase/migrations/` | The database in five parts: core, vendors, payments, closet, admin. Every table has row-level security. |
| `supabase/seed.sql` | Categories, traditions, and the sample events |
| `lib/payments.ts`, `lib/closet-payments.ts` | Checkout, refunds, deposit holds, and webhook handling |
| `lib/email.ts`, `lib/notify.ts` | Transactional emails |
| `app/api/` | Server routes for payments, webhooks, notifications, cron, and exports |
| `tools/tests/` | Database security tests (`npm run test:db`) |
| `tools/local-backend/` | Local stand-ins for Supabase and Stripe, for testing without accounts |
| `tools/gen-types.mjs` | Regenerates `lib/supabase/database.types.ts` from the migrations (`npm run gen-types`) |

Security lives in the database. Each role (customer, organizer, vendor, admin) gets only the rows and columns it needs. Payment records are written only by the server, using the secret key.
