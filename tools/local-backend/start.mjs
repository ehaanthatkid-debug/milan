// Try the whole site on this computer with no accounts:  npm run local
//
// Starts the local stand-ins for Supabase and Stripe plus the website at
// http://localhost:3000. The first person to sign up becomes the admin, so
// every screen can be explored. Everything is in memory: accounts and listings
// disappear when this stops, no email is sent, and no card is charged.
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LOCAL, startLocalBackend } from "./server.mjs";
import { STRIPE_LOCAL, startStripeMock } from "./stripe-mock.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = process.env.PORT ?? "3000";
const site = `http://localhost:${PORT}`;

const { db } = await startLocalBackend();
// Local only: on the real site, the first admin is set by hand (see SETUP.md, step 3).
await db.exec(`
  create function private.local_first_user_is_admin() returns trigger language plpgsql security definer set search_path = '' as $$
  begin
    if not exists (select 1 from public.profiles) then
      new.role := 'admin';
    end if;
    return new;
  end;
  $$;
  create trigger local_first_user_is_admin before insert on public.profiles
    for each row execute function private.local_first_user_is_admin();
`);
startStripeMock({ site });

const next = spawn(process.execPath, [join(root, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", PORT], {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: LOCAL.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: LOCAL.anonKey,
    SUPABASE_SECRET_KEY: LOCAL.serviceKey,
    STRIPE_SECRET_KEY: STRIPE_LOCAL.secretKey,
    STRIPE_WEBHOOK_SECRET: STRIPE_LOCAL.webhookSecret,
    STRIPE_API_BASE: STRIPE_LOCAL.base,
    NEXT_PUBLIC_SITE_URL: site,
    CRON_SECRET: "local-only",
    // Never send real email from the local copy, even if .env.local has a key.
    RESEND_API_KEY: "",
  },
});
console.log(`\nMilan is starting at ${site}  (sign up first to become the admin)\n`);

const stop = () => {
  next.kill();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", (code) => process.exit(code ?? 0));
