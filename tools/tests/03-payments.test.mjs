// Part 3: payment records are server-only; people read only their own.
import { check, eventInsert, setup, summary } from "./helpers.mjs";

const { users, user, as, denied, organizer } = await setup();
await user("admin", "admin");
await organizer("olu", "admin");
await user("bea"); // buyer
await user("eve"); // someone else

let r;
const ins = eventInsert({ ticketing: "milan" });
const [evt] = await as("olu", ins.sql, ins.params);
check("organizers can choose to sell tickets through Milan", evt.ticketing === "milan");

await as("olu", "insert into public.ticket_types (event_id, name, price_cents, capacity) values ($1, 'General', 2000, 2)", [evt.id]);
check("others cannot add ticket types to someone's event", !!(await denied("eve", "insert into public.ticket_types (event_id, name, price_cents, capacity) values ($1, 'Fake', 100, 5)", [evt.id])));
check("ticket prices must be at least $1", !!(await denied("olu", "insert into public.ticket_types (event_id, name, price_cents, capacity) values ($1, 'Cheap', 50, 5)", [evt.id])));
r = await as("anon", "select count(*)::int n from public.ticket_types");
check("ticket types of pending events are hidden", r[0].n === 0);
await as("admin", "select public.review_event($1, true)", [evt.id]);
r = await as("anon", "select name, price_cents from public.ticket_types");
check("ticket types of approved events are public", r.length === 1 && r[0].price_cents === 2000);
const [tt] = await as("anon", "select id from public.ticket_types");
r = await as("anon", "select remaining::int from public.ticket_availability($1)", [evt.id]);
check("availability starts at capacity", r[0].remaining === 2);

// People can't write payment records
const orderSql = `insert into public.orders (kind, buyer_id, seller_id, event_id, description, subtotal_cents, fee_cents, total_cents, stripe_account_id, status)
  values ('ticket', $1, $2, $3, 'x', 2000, 120, 2120, 'acct_test', 'paid')`;
check("people cannot create orders", !!(await denied("bea", orderSql, [users.bea, users.olu, evt.id])));
check("people cannot create tickets", !!(await denied("bea", "insert into public.tickets (order_id, event_id, ticket_type_id, holder_id, code) values (gen_random_uuid(), $1, $2, $3, 'X')", [evt.id, tt.id, users.bea])));
check("people cannot create payout accounts", !!(await denied("olu", "insert into public.payout_accounts (profile_id, stripe_account_id, charges_enabled) values ($1, 'acct_x', true)", [users.olu])));
check("nobody can read the webhook log", !!(await denied("admin", "select * from public.stripe_events")) || (await as("admin", "select count(*)::int n from public.stripe_events").catch(() => [{ n: 0 }]))[0].n === 0);

// The server writes them (secret key)
const [order] = await as(
  "service",
  `insert into public.orders (kind, buyer_id, seller_id, event_id, description, subtotal_cents, fee_cents, total_cents, stripe_account_id, status, expires_at)
   values ('ticket', $1, $2, $3, '1 x General', 2000, 120, 2120, 'acct_test', 'pending', now() + interval '30 minutes') returning id`,
  [users.bea, users.olu, evt.id],
);
await as("service", "insert into public.order_lines (order_id, ticket_type_id, name, quantity, unit_price_cents) values ($1, $2, 'General', 1, 2000)", [order.id, tt.id]);
r = await as("anon", "select held::int, remaining::int from public.ticket_availability($1)", [evt.id]);
check("an unpaid checkout holds its tickets", r[0].held === 1 && r[0].remaining === 1);
check("order totals must add up", !!(await denied("service", "insert into public.orders (kind, buyer_id, seller_id, description, subtotal_cents, fee_cents, total_cents, stripe_account_id) values ('ticket', $1, $2, 'x', 100, 6, 999, 'acct')", [users.bea, users.olu])));
await as("service", "update public.orders set status = 'paid', paid_at = now() where id = $1", [order.id]);
await as("service", "insert into public.tickets (order_id, event_id, ticket_type_id, holder_id, code) values ($1, $2, $3, $4, 'MLN-TEST-1')", [order.id, evt.id, tt.id, users.bea]);
r = await as("anon", "select sold::int, held::int, remaining::int from public.ticket_availability($1)", [evt.id]);
check("paid tickets count as sold", r[0].sold === 1 && r[0].held === 0 && r[0].remaining === 1);

r = await as("bea", "select count(*)::int n from public.orders");
check("buyers see their own orders", r[0].n === 1);
r = await as("olu", "select count(*)::int n from public.orders");
check("sellers see orders paid to them", r[0].n === 1);
r = await as("eve", "select count(*)::int n from public.orders");
check("other people can't see the order", r[0].n === 0);
r = await as("bea", "select code from public.tickets");
check("ticket holders see their tickets", r[0]?.code === "MLN-TEST-1");
r = await as("olu", "select count(*)::int n from public.tickets");
check("the organizer sees tickets for their event (for the door)", r[0].n === 1);
r = await as("eve", "select count(*)::int n from public.tickets");
check("nobody else sees the tickets", r[0].n === 0);
r = await as("bea", "select count(*)::int n from public.order_lines");
check("order lines follow the order's visibility", r[0].n === 1);
r = await as("eve", "select count(*)::int n from public.order_lines");
check("...and stay hidden from others", r[0].n === 0);

check("ticket types that sold can't be deleted", (await as("olu", "delete from public.ticket_types where id = $1 returning id", [tt.id])).length === 0);

// Payout accounts
await as("service", "insert into public.payout_accounts (profile_id, stripe_account_id, charges_enabled) values ($1, 'acct_olu', true)", [users.olu]);
r = await as("olu", "select stripe_account_id from public.payout_accounts");
check("people see their own payout account", r[0]?.stripe_account_id === "acct_olu");
r = await as("bea", "select count(*)::int n from public.payout_accounts");
check("...and nobody else's", r[0].n === 0);

process.exitCode = summary("Part 3") ? 1 : 0;
