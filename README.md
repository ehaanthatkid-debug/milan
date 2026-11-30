# Milan

**Milan** (मिलन · ملن · ਮਿਲਨ · মিলন — "coming together") is where people in Seattle and the Eastside find South Asian events, for every tradition in the community.

This branch (`real-site`) is the real site: accounts, a database, organizer submissions, and admin review. The original investor demo, with sample vendors, the Festive Closet, and test checkout, lives on `main` at https://ehaanthatkid-debug.github.io/milan/.

## What works

- **Accounts:** sign up with email and password, or with Google. Everyone starts as a customer.
- **Roles:** customers can ask to become organizers, and an admin approves them. Admins approve organizers and events, and can change anyone's role.
- **Events:** organizers submit an event (title, date, time, venue, price, category, age group, photo, optional ticket link). It stays hidden until an admin approves it. If an organizer edits a live event, it goes back to review.
- **Browsing:** search; filters for category, date, price, age, and city; grid, list, and calendar views; and an event page with a map link, directions, and add to calendar (Google, Apple, Outlook).
- **RSVPs:** Going / Interested is free. Everyone sees the counts, but nobody sees who RSVP'd.
- **Sample data:** `supabase/seed.sql` adds 11 sample events so the site isn't empty. They're labeled "Sample" everywhere and listed under "Sample organizer".

Milan doesn't take payments. Paid events show a price and link to the organizer's own ticket page.

## How it's built

Next.js (App Router) · TypeScript · Tailwind CSS · Framer Motion · Supabase (Postgres, Auth, Storage) · hosted on Vercel.

| Where | What |
| --- | --- |
| `supabase/migrations/` | The database: tables, roles, row-level security, image bucket |
| `supabase/seed.sql` | Categories and the sample events |
| `lib/supabase/` | Supabase clients for the browser, the server, and the proxy |
| `lib/queries.ts` | Server-side data loading |
| `app/organizer`, `app/admin` | Organizer dashboard and admin review |
| `proxy.ts` | Keeps people signed in between pages |

Security lives in the database, not the website code. Every table has row-level security, and each role gets only the columns it needs. For example, an organizer can't approve their own event or set its status, and nobody can change their own role.

## Set it up

### 1. Supabase (database and sign-in)

1. Create a free project at https://supabase.com. Save the database password in a password manager.
2. Open **SQL Editor**. Paste and run all of `supabase/migrations/20261129000000_initial_schema.sql`, then all of `supabase/seed.sql`.
3. Under **Authentication → URL Configuration**:
   - Set **Site URL** to your Vercel address.
   - Add these **Redirect URLs**: `http://localhost:3000/**`, `https://*-<your-vercel-team>.vercel.app/**`, and your production address followed by `/**`.
4. Copy your keys from **Project Settings → API Keys**: the **Project URL** and the **Publishable key**.

### 2. Run it on your computer

```bash
cp .env.example .env.local
npm install
npm run dev
```

Paste the two values into `.env.local`, then open http://localhost:3000. `.env.local` is never committed.

### 3. Vercel (hosting)

1. Sign in at https://vercel.com with GitHub and import the `milan` repository.
2. Before the first deploy, add these two **Environment Variables**: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Each push to a branch gets its own preview link. Pushing to `main` updates the production site.

### 4. Make yourself an admin

Sign up on the site, then run this in the Supabase SQL Editor (use your own email):

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

After that, you can manage everyone else's role from the **Admin** page.

### 5. Google sign-in (optional)

1. In Google Cloud Console, create an OAuth client ID (type: Web application).
2. Add `https://<your-project>.supabase.co/auth/v1/callback` as an authorized redirect URI.
3. Paste the client ID and secret into Supabase under **Authentication → Sign In / Providers → Google**.

### Emails

Milan itself sends no email. Supabase sends a confirmation link to people who sign up with email. To change that, turn **Confirm email** off under **Authentication → Sign In / Providers → Email**. Before launch, also connect your own email sender (custom SMTP), because Supabase's built-in sender is rate-limited.

## Remove the sample events

```sql
delete from public.events where is_sample;
```
