# Putting Milan online: step by step

This guide takes the code in this repository to a live website. Do the steps in order. Each one says exactly where to click. It takes about an hour, plus waiting for an adult to set up Stripe.

You'll collect a few **keys** (long codes) along the way. Keep them in a password manager. Never paste them into the code, a chat, or a document. They only go in two places: Vercel's settings and, if you run the site on your own computer, a file called `.env.local` (which is never uploaded to GitHub).

| Step | Account | Who | Needed for |
| --- | --- | --- | --- |
| 1 | Supabase | You | Everything (database, sign-in, photos) |
| 2 | Vercel | You | The website itself |
| 3 | Make yourself admin | You | Approving listings |
| 4 | Stripe (test mode) | **An adult** owns it | Payments |
| 5 | Resend | You or the adult | Sending emails |
| 6 | Google sign-in | You | Optional "Continue with Google" |
| 7 | Domain name | Adult (costs money) | Optional, needed for real emails |

---

## 1. Supabase (database, sign-in, and photos): free

1. Go to **https://supabase.com** and click **Start your project**.
2. Click **Continue with GitHub** and approve.
3. If asked to create an organization: name it **Milan**, type **Personal**, plan **Free**, then **Create organization**.
4. Click **New project**:
   - **Name:** `milan`
   - **Database password:** click **Generate a password**, then save it in your password manager.
   - **Region:** **West US (Oregon)**
   - Click **Create new project** and wait about 2 minutes.
5. Create the tables. In the left sidebar, click **SQL Editor**, then **+ New query**. For each file below, open it on GitHub (in this repository, branch `real-site`), copy everything, paste it into the editor, and click **Run**. You should see "Success. No rows returned." Do them in this order:
   1. `supabase/migrations/20261214000001_core.sql`
   2. `supabase/migrations/20261214000002_vendors.sql`
   3. `supabase/migrations/20261214000003_payments.sql`
   4. `supabase/migrations/20261214000004_closet.sql`
   5. `supabase/migrations/20261214000005_admin.sql`
   6. `supabase/seed.sql` (categories, traditions, and the 11 events marked "Sample")
6. Copy your keys. Click the **gear (Project Settings)**:
   - **Data API:** copy the **Project URL**. This is `NEXT_PUBLIC_SUPABASE_URL`.
   - **API Keys:** copy the **Publishable key** (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Then click **Reveal** next to the **Secret key** and copy it (`SUPABASE_SECRET_KEY`). The secret key is powerful, so only paste it into Vercel.
7. Turn on email sign-in. Click **Authentication**, then **Sign In / Providers**, then **Email**. Make sure it's enabled and **Confirm email** is on.

You'll come back to Supabase in step 2 to add the website's address.

## 2. Vercel (the website): free to start

1. Go to **https://vercel.com/signup**, choose **Hobby**, and click **Continue with GitHub**.
2. Click **Add New…**, then **Project**, find **milan**, and click **Import**.
3. Open **Environment Variables** and add each of these (name on the left, value on the right):

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | from step 1.6 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | from step 1.6 |
   | `SUPABASE_SECRET_KEY` | from step 1.6 |
   | `CRON_SECRET` | any long random string (make one in your password manager) |

   Stripe and Resend keys come later. The site works without them: payments show "coming soon" and emails are logged but not sent.
4. Click **Deploy** and wait about 2 minutes.
5. Point Vercel at the right branch. The new site lives on the `real-site` branch; the old demo is on `main`. In the project, open **Settings**, then **Environments**, then **Production**, and set **Branch Tracking** to `real-site` (on older layouts: **Settings**, then **Git**, then **Production Branch**). Save, then go to **Deployments** and click **Redeploy** on the latest one.
6. Open **Settings**, then **Domains**, and copy your site address (like `milan-abc.vercel.app`). Add one more environment variable: `NEXT_PUBLIC_SITE_URL` = `https://` + that address. Redeploy again.
7. Back in **Supabase**, click **Authentication**, then **URL Configuration**:
   - **Site URL:** your `https://…vercel.app` address
   - **Redirect URLs:** add `https://YOUR-ADDRESS/**` and `http://localhost:3000/**`

> **Cost note:** Vercel's free Hobby plan is for non-commercial use. Once Milan takes real money, switch to Pro (about $20/month).

## 3. Make yourself an admin

1. Open your site, click **Sign in**, then **Create account**, and sign up with your own email. Confirm it from the email Supabase sends.
2. In **Supabase**, open **SQL Editor**, then **+ New query**. Paste this, with your email in place of the example, and click **Run**:

   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

3. Refresh the site. You'll see a shield icon: that's the **Admin** dashboard. From there you can approve organizers, vendors, events, and outfits, and make other people admins.

## 4. Stripe payments (test mode only, owned by an adult)

Stripe requires the account owner to be 18 or older. Have the adult who will own Milan's Stripe account do this part. **Milan stays in test mode**: no real money moves, and the code refuses live keys.

1. The adult goes to **https://dashboard.stripe.com/register** and creates an account. They do **not** need to activate payments or add a bank account for test mode.
2. Make sure the dashboard is in **Test mode** (toggle at the top right, or a **Sandbox**).
3. Turn on Connect, which pays organizers, vendors, and sellers:
   1. In the left menu, click **Connect**, then **Get started**.
   2. Choose **Platform or marketplace**, and pick **Express** accounts if asked.
   3. Open **Settings**, then **Connect**, then **Branding**, and set the business name to Milan, plus a color and icon. Stripe needs this before onboarding works.
4. Get the test key. Click **Developers**, then **API keys**, and copy the **Secret key** (it starts with `sk_test_`). This is `STRIPE_SECRET_KEY`.
5. Add webhooks, which tell Milan when payments happen. Click **Developers**, then **Webhooks**, then **Add endpoint**. Create two endpoints, both with the URL `https://YOUR-ADDRESS/api/stripe/webhook`:
   - **Endpoint 1**, "Events on: Your account". Select these events: `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `payment_intent.amount_capturable_updated`, `payment_intent.canceled`, `payment_intent.succeeded`, `payment_intent.payment_failed`.
   - **Endpoint 2**, "Events on: Connected accounts". Select `account.updated`.
   - After creating each one, click **Reveal** under **Signing secret** and copy it (it starts with `whsec_`).
6. In **Vercel**, add `STRIPE_SECRET_KEY`, and add `STRIPE_WEBHOOK_SECRET` with both signing secrets separated by a comma (`whsec_aaa,whsec_bbb`). Then redeploy.
7. Test it:
   1. On your site, open **Payouts** from the menu, click **Set up with Stripe**, and use Stripe's test data.
   2. Buy something using card **4242 4242 4242 4242**, any future date, and any CVC.
   3. To test a decline, use **4000 0000 0000 0002**.

Going live later is a deliberate decision for the adult owner. It means activating the Stripe account, a legal review, and changing one guarded line in `lib/stripe.ts`. Don't do it as part of setup.

## 5. Resend (emails): free tier

1. Go to **https://resend.com** and sign up.
2. Click **API Keys**, then **Create API key** (permission: **Sending access**), and copy it. This is `RESEND_API_KEY`.
3. Set where emails come from (this becomes `EMAIL_FROM`):
   - **For now:** use `Milan <onboarding@resend.dev>`. Resend then only delivers to the email you signed up with, which is fine for testing.
   - **For real users:** you need a domain (step 7). In Resend, click **Domains**, then **Add domain**, and add the DNS records it shows at your domain provider. Then use something like `Milan <hello@yourdomain.com>`.
4. In **Vercel**, add `RESEND_API_KEY` and `EMAIL_FROM` (optionally `EMAIL_REPLY_TO`), then redeploy.
5. Recommended: make Supabase's sign-up emails go through Resend too. In **Supabase**, click **Authentication**, then **Emails**, then **SMTP Settings**, and turn on custom SMTP:
   - **Host:** `smtp.resend.com`
   - **Port:** `465`
   - **Username:** `resend`
   - **Password:** your Resend API key
   - **Sender:** same as `EMAIL_FROM`

   Supabase's built-in sender only allows a few emails an hour.

Milan only sends transactional emails to people with accounts: welcome, booking updates, receipts, refunds, and reminders the day before. Every email is listed in **Admin**, under **Emails**.

## 6. Google sign-in (optional)

1. Go to **https://console.cloud.google.com** and create a project called `Milan`.
2. Open **APIs & Services**, then **OAuth consent screen**. Choose **External**, then fill in the app name (Milan), a support email, and a developer email. Save.
3. Open **Credentials**, then **Create credentials**, then **OAuth client ID**:
   - **Application type:** **Web application**
   - **Authorized redirect URIs:** `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`. The project ref is the part before `.supabase.co` in your Supabase URL.
   - Click **Create**, then copy the **Client ID** and **Client secret**.
4. In **Supabase**, click **Authentication**, then **Sign In / Providers**, then **Google**. Enable it, paste both values, and save.

## 7. Domain name (optional, costs money)

A domain like `milanseattle.com` makes emails trustworthy and the site easier to share. Check that the name and trademark are available first. An adult buys it (about $15 a year). Then:

1. In **Vercel**, open **Settings**, then **Domains**, and add the domain. Follow the DNS instructions.
2. Update `NEXT_PUBLIC_SITE_URL`, the Supabase **Site URL** and **Redirect URLs**, and both Stripe webhook URLs to the new address.
3. Verify the domain in Resend (step 5.3).

---

## Running it on your own computer

```bash
npm install
cp .env.example .env.local
npm run dev
```

Fill in `.env.local` with the same values you put in Vercel. To try everything with no accounts at all, run `npm run local` and open http://localhost:3000. It uses local stand-ins for Supabase and Stripe. The first person to sign up becomes the admin, and everything resets when you stop it.

## Checks

- `npm run test:db` runs 157 database security checks: who can see and change what.
- `npm run lint` and `npx tsc --noEmit` check the code.
