// Shared helpers for the database tests: a fresh database, users with roles,
// and a way to run SQL as each of them.
import { createDatabase, runAs } from "../local-backend/db.mjs";

let passed = 0;
let failed = 0;

export function check(name, ok, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  (${detail})` : ""}`);
}

export function summary(label) {
  console.log(`\n${label}: ${passed} passed, ${failed} failed`);
  return failed;
}

export async function setup({ seed = true } = {}) {
  const db = await createDatabase({ seed });
  const users = {};

  /** Create a user (as if they signed up), optionally with a role set directly. */
  async function user(name, role = "customer") {
    const id = crypto.randomUUID();
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
      id,
      `${name}@example.test`,
      JSON.stringify({ full_name: name[0].toUpperCase() + name.slice(1), accepted_terms: "true" }),
    ]);
    if (role !== "customer") await db.query("update public.profiles set role = $1 where id = $2", [role, id]);
    users[name] = id;
    return id;
  }

  /** Run SQL as a user name, "anon", or "service". */
  async function as(who, sql, params = []) {
    const ctx =
      who === "anon" ? { role: "anon" } : who === "service" ? { role: "service_role" } : { role: "authenticated", userId: users[who] };
    return runAs(db, ctx, async (tx) => (await tx.query(sql, params)).rows);
  }

  /** The error message if the SQL fails as that user, or false if it succeeds. */
  async function denied(who, sql, params = []) {
    try {
      await as(who, sql, params);
      return false;
    } catch (e) {
      return e.message || true;
    }
  }

  /** Make an approved organizer (with a public page) the proper way. */
  async function organizer(name, admin) {
    await user(name);
    await as(name, "insert into public.organizer_requests (organization_name, about) values ($1, 'We host events')", [`${name} Events`]);
    const [req] = await as(admin, "select id from public.organizer_requests where user_id = $1 and status = 'pending'", [users[name]]);
    await as(admin, "select public.review_organizer_request($1, true)", [req.id]);
    return users[name];
  }

  return { db, users, user, as, denied, organizer };
}

export const eventInsert = (overrides = {}) => {
  const v = {
    organizer_name: "Test Org",
    title: "Test Garba Night",
    category_id: "garba",
    tradition_id: "hindu",
    event_date: "2027-06-01",
    start_time: "19:00",
    venue_name: "Hall",
    address: "1 Main St, Bellevue, WA 98004",
    city: "Bellevue",
    source_url: "https://example.org/garba",
    ...overrides,
  };
  const cols = Object.keys(v);
  return {
    sql: `insert into public.events (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning *`,
    params: Object.values(v),
  };
};
