// For local testing only. Builds an in-memory Postgres that looks enough like a
// Supabase project (roles, auth and storage schemas) to run Milan's real
// migrations and row-level security, so the site can be tested before any
// account exists. Production uses a real Supabase project.
import { PGlite, types } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const SUPABASE_DIR = join(here, "..", "..", "supabase");

/** Return values shaped like Supabase's REST API JSON. */
export const parsers = {
  [types.DATE]: (v) => v,
  [types.TIMESTAMPTZ]: (v) => new Date(v).toISOString(),
  [types.TIMESTAMP]: (v) => v,
  [types.NUMERIC]: (v) => Number(v),
  [types.INT8]: (v) => Number(v),
};

const STUBS = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  -- Supabase's defaults: new objects in public are granted to the API roles (migrations then narrow them).
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

  create schema extensions;
  grant usage on schema extensions to anon, authenticated, service_role;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    encrypted_password text,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    raw_app_meta_data jsonb not null default '{}'::jsonb,
    email_confirmed_at timestamptz default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    ), '')::uuid
  $$;
  create function auth.role() returns text language sql stable as $$
    select nullif(current_setting('request.jwt.claim.role', true), '')
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  grant execute on all functions in schema auth to anon, authenticated, service_role;

  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key, name text not null, public boolean not null default false,
    file_size_limit bigint, allowed_mime_types text[], created_at timestamptz not null default now()
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner_id text default (auth.uid())::text,
    metadata jsonb,
    created_at timestamptz not null default now(),
    unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated, service_role;
  grant select on storage.buckets to anon, authenticated;
  grant all on storage.buckets to service_role;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  create function storage.filename(name text) returns text language sql immutable as $$
    select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)]
  $$;
  grant execute on all functions in schema storage to anon, authenticated, service_role;
`;

export function migrationFiles() {
  const dir = join(SUPABASE_DIR, "migrations");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => join(dir, f));
}

/** A fresh database with every migration applied, plus the seed data unless `seed` is false. */
export async function createDatabase({ seed = true } = {}) {
  const db = new PGlite({ extensions: { btree_gist }, parsers });
  await db.exec(STUBS);
  for (const file of migrationFiles()) {
    try {
      await db.exec(readFileSync(file, "utf8"));
    } catch (e) {
      throw new Error(`${file}: ${e.message}`);
    }
  }
  if (seed) await db.exec(readFileSync(join(SUPABASE_DIR, "seed.sql"), "utf8"));
  return db;
}

/** Run `fn` inside a transaction as a Supabase API role, the way a request from the site would. */
export async function runAs(db, { role, userId = "", email = "" }, fn) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role === "service_role" ? "service_role" : role === "authenticated" ? "authenticated" : "anon"}`);
    const claims = JSON.stringify(userId ? { sub: userId, role, email } : { role });
    await tx.query(
      "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true), set_config('request.jwt.claim.role', $3, true)",
      [userId, claims, role],
    );
    return fn(tx);
  });
}
