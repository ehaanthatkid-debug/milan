// For local testing only: a small stand-in for a Supabase project's REST, Auth,
// and Storage APIs, backed by the real migrations in an in-memory Postgres.
// It speaks just enough of each API for supabase-js as Milan uses it.
//
//   npm run local-backend        (then `npm run dev` with .env.local pointing here)
//
// Accounts created here exist only in memory and vanish when it stops.
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import http from "node:http";
import { createDatabase, runAs } from "./db.mjs";

export const LOCAL = {
  url: "http://127.0.0.1:54321",
  anonKey: "local-anon-key",
  serviceKey: "local-service-key",
};
const JWT_SECRET = "local-only-jwt-secret";

const b64url = (buf) => Buffer.from(buf).toString("base64url");
function signJwt(payload) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  return `${head}.${body}.${b64url(createHmac("sha256", JWT_SECRET).update(`${head}.${body}`).digest())}`;
}
function verifyJwt(token) {
  const [head, body, sig] = String(token).split(".");
  if (!sig) return null;
  const expected = b64url(createHmac("sha256", JWT_SECRET).update(`${head}.${body}`).digest());
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString());
  return payload.exp * 1000 > Date.now() ? payload : null;
}
const hashPassword = (pw) => {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 32).toString("hex")}`;
};
const checkPassword = (pw, stored) => {
  const [salt, hash] = String(stored).split(":");
  return !!hash && timingSafeEqual(Buffer.from(hash, "hex"), scryptSync(pw, salt, 32));
};

const IDENT = /^[a-z_][a-z0-9_]*$/;
const ident = (name) => {
  if (!IDENT.test(name)) throw httpError(400, "PGRST100", `Unsupported name: ${name}`);
  return `"${name}"`;
};
function httpError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

const OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike" };

/** One PostgREST filter ("eq.5", "in.(a,b)", "is.null", "not.is.null", "cs.{a,b}") as SQL. */
function filterSql(column, raw, params) {
  let negate = false;
  let value = raw;
  if (value.startsWith("not.")) {
    negate = true;
    value = value.slice(4);
  }
  const dot = value.indexOf(".");
  const op = value.slice(0, dot);
  const arg = value.slice(dot + 1);
  let sql;
  if (op === "is") {
    sql = `${ident(column)} is ${arg === "null" ? "null" : arg === "true" ? "true" : "false"}`;
  } else if (op === "in") {
    const items = arg
      .replace(/^\(|\)$/g, "")
      .split(",")
      .map((s) => s.trim().replace(/^"|"$/g, ""))
      .filter((s) => s.length);
    params.push(items);
    sql = `${ident(column)}::text = any($${params.length}::text[])`;
  } else if (op === "cs" || op === "ov") {
    params.push(arg.replace(/^\{|\}$/g, "").split(",").filter(Boolean));
    sql = `${ident(column)} ${op === "cs" ? "@>" : "&&"} $${params.length}`;
  } else if (OPS[op]) {
    params.push(op.endsWith("like") ? arg.replace(/\*/g, "%") : arg);
    sql = `${ident(column)} ${OPS[op]} $${params.length}`;
  } else {
    throw httpError(400, "PGRST100", `Unsupported filter: ${op}`);
  }
  return negate ? `not (${sql})` : sql;
}

function parseQuery(search) {
  const params = [];
  const where = [];
  let columns = "*";
  let order = "";
  let limit = "";
  let offset = "";
  for (const [key, value] of search) {
    if (key === "select") {
      const cols = value.split(",").map((c) => c.trim()).filter(Boolean);
      columns = cols.length === 0 || cols.includes("*") ? "*" : cols.map(ident).join(", ");
    } else if (key === "order") {
      order = ` order by ${value
        .split(",")
        .map((part) => {
          const [col, ...mods] = part.split(".");
          return [ident(col), mods.includes("desc") ? "desc" : "asc", mods.includes("nullslast") ? "nulls last" : mods.includes("nullsfirst") ? "nulls first" : ""].join(" ");
        })
        .join(", ")}`;
    } else if (key === "limit") {
      limit = ` limit ${Number(value)}`;
    } else if (key === "offset") {
      offset = ` offset ${Number(value)}`;
    } else if (key === "or") {
      const parts = value.replace(/^\(|\)$/g, "").split(/,(?![^(]*\))/);
      where.push(`(${parts.map((p) => {
        const i = p.indexOf(".");
        return filterSql(p.slice(0, i), p.slice(i + 1), params);
      }).join(" or ")})`);
    } else if (key === "on_conflict" || key === "columns") {
      continue;
    } else {
      where.push(filterSql(key, value, params));
    }
  }
  return { params, where: where.length ? ` where ${where.join(" and ")}` : "", columns, order, limit, offset };
}

function pgError(e) {
  const map = { "42501": 403, "23505": 409, "23503": 409, "23514": 400, "22P02": 400, P0001: 400, P0002: 404, "42883": 404, "42P01": 404 };
  const status = e.status ?? (map[e.code] ?? 400);
  return { status, body: { code: e.code ?? "PGRST000", message: e.message, details: e.detail ?? null, hint: e.hint ?? null } };
}

function pick(row, columns) {
  if (columns === "*") return row;
  const keep = columns.split(", ").map((c) => c.replaceAll('"', ""));
  return Object.fromEntries(keep.map((k) => [k, row[k]]));
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

/** The file part of a multipart/form-data body, as sent by storage-js for File and Blob uploads. */
function multipartFile(buf, contentType) {
  const boundary = `--${/boundary=([^;]+)/.exec(contentType)[1]}`;
  const text = buf.toString("latin1");
  for (const part of text.split(boundary)) {
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd < 0) continue;
    const head = part.slice(0, headerEnd);
    if (!/filename=|content-type/i.test(head) || /name="cacheControl"/.test(head)) continue;
    const type = /content-type:\s*([^\r\n]+)/i.exec(head)?.[1] ?? "application/octet-stream";
    const body = part.slice(headerEnd + 4).replace(/\r\n$/, "");
    return { bytes: Buffer.from(body, "latin1"), type };
  }
  return null;
}

export async function startLocalBackend({ port = 54321, seed = true, log = true } = {}) {
  const db = await createDatabase({ seed });
  const refreshTokens = new Map();
  const files = new Map();
  const returnTypes = new Map();

  function userJson(row) {
    return {
      id: row.id,
      aud: "authenticated",
      role: "authenticated",
      email: row.email,
      email_confirmed_at: row.email_confirmed_at,
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: row.raw_user_meta_data ?? {},
      identities: [],
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }
  function session(row) {
    const now = Math.floor(Date.now() / 1000);
    const access_token = signJwt({
      sub: row.id,
      email: row.email,
      role: "authenticated",
      aud: "authenticated",
      iat: now,
      exp: now + 3600,
      session_id: randomUUID(),
    });
    const refresh_token = randomBytes(24).toString("hex");
    refreshTokens.set(refresh_token, row.id);
    return { access_token, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token, user: userJson(row) };
  }

  function caller(req) {
    const bearer = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
    const claims = verifyJwt(bearer);
    if (claims) return { role: "authenticated", userId: claims.sub, email: claims.email };
    if (bearer === LOCAL.serviceKey || req.headers.apikey === LOCAL.serviceKey) return { role: "service_role" };
    return { role: "anon" };
  }

  async function functionShape(name) {
    if (!returnTypes.has(name)) {
      const r = await db.query(
        "select p.proretset as set, t.typname as type, t.typtype as kind from pg_proc p join pg_type t on t.oid = p.prorettype where p.proname = $1 and p.pronamespace = 'public'::regnamespace",
        [name],
      );
      if (!r.rows[0]) throw httpError(404, "PGRST202", `Could not find the function public.${name}`);
      returnTypes.set(name, r.rows[0]);
    }
    return returnTypes.get(name);
  }

  async function rest(req, res, url, path) {
    const who = caller(req);
    const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    const prefer = req.headers.prefer ?? "";
    const send = (status, body, headers = {}) => {
      if (wantsObject && Array.isArray(body)) {
        if (body.length !== 1) {
          return json(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${body.length} rows`, hint: null });
        }
        body = body[0];
      }
      json(res, status, body, headers);
    };

    const rpc = /^rpc\/(\w+)$/.exec(path);
    if (rpc) {
      const name = rpc[1];
      const shape = await functionShape(name);
      const args = JSON.parse((await readBody(req)).toString() || "{}");
      const keys = Object.keys(args);
      const call = `public.${ident(name)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(", ")})`;
      const rows = await runAs(db, who, async (tx) => (await tx.query(`select * from ${call}`, keys.map((k) => args[k]))).rows);
      if (shape.type === "void") return send(200, null);
      if (shape.set || shape.kind === "c" || shape.type === "record") return send(200, rows);
      return send(200, rows[0]?.[name] ?? null);
    }

    const table = ident(path);
    const q = parseQuery(url.searchParams);
    const method = req.method;

    if (method === "GET" || method === "HEAD") {
      const result = await runAs(db, who, async (tx) => {
        const rows = (await tx.query(`select ${q.columns} from public.${table}${q.where}${q.order}${q.limit}${q.offset}`, q.params)).rows;
        let total;
        if (/count=exact/.test(prefer)) total = (await tx.query(`select count(*)::int as n from public.${table}${q.where}`, q.params)).rows[0].n;
        return { rows, total };
      });
      const headers = result.total !== undefined ? { "content-range": `0-${Math.max(result.rows.length - 1, 0)}/${result.total}` } : {};
      if (method === "HEAD") {
        res.writeHead(200, { ...cors, ...headers });
        return res.end();
      }
      return send(200, result.rows, headers);
    }

    const returning = /return=representation/.test(prefer);
    if (method === "POST") {
      const input = JSON.parse((await readBody(req)).toString());
      const rows = Array.isArray(input) ? input : [input];
      const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
      const params = [];
      const values = rows.map((r) => `(${cols.map((c) => (c in r ? (params.push(r[c]), `$${params.length}`) : "default")).join(", ")})`);
      const upsert = /resolution=merge-duplicates/.test(prefer) && url.searchParams.get("on_conflict");
      const conflict = upsert
        ? ` on conflict (${url.searchParams.get("on_conflict").split(",").map(ident).join(", ")}) do update set ${cols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}`
        : /resolution=ignore-duplicates/.test(prefer)
          ? " on conflict do nothing"
          : "";
      const out = await runAs(db, who, async (tx) =>
        (await tx.query(`insert into public.${table} (${cols.map(ident).join(", ")}) values ${values.join(", ")}${conflict}${returning ? " returning *" : ""}`, params)).rows,
      );
      return returning ? send(201, out.map((r) => pick(r, q.columns))) : (res.writeHead(201, cors), res.end());
    }
    if (method === "PATCH") {
      const input = JSON.parse((await readBody(req)).toString());
      const cols = Object.keys(input);
      const params = [...q.params];
      const sets = cols.map((c) => (params.push(input[c]), `${ident(c)} = $${params.length}`));
      const out = await runAs(db, who, async (tx) =>
        (await tx.query(`update public.${table} set ${sets.join(", ")}${q.where}${returning ? " returning *" : ""}`, params)).rows,
      );
      return returning ? send(200, out.map((r) => pick(r, q.columns))) : (res.writeHead(204, cors), res.end());
    }
    if (method === "DELETE") {
      const out = await runAs(db, who, async (tx) => (await tx.query(`delete from public.${table}${q.where}${returning ? " returning *" : ""}`, q.params)).rows);
      return returning ? send(200, out.map((r) => pick(r, q.columns))) : (res.writeHead(204, cors), res.end());
    }
    throw httpError(405, "PGRST000", "Method not allowed");
  }

  async function auth(req, res, url, path) {
    const body = req.method === "POST" || req.method === "PUT" ? JSON.parse((await readBody(req)).toString() || "{}") : {};
    if (path === "signup" && req.method === "POST") {
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!email.includes("@")) return json(res, 400, { code: "validation_failed", msg: "Unable to validate email address: invalid format" });
      if (String(body.password ?? "").length < 6) return json(res, 422, { code: "weak_password", msg: "Password should be at least 6 characters." });
      const existing = await db.query("select id from auth.users where email = $1", [email]);
      if (existing.rows.length) return json(res, 422, { code: "user_already_exists", msg: "User already registered" });
      const row = (
        await db.query("insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3) returning *", [
          email,
          hashPassword(body.password),
          JSON.stringify(body.data ?? {}),
        ])
      ).rows[0];
      return json(res, 200, session(row));
    }
    if (path === "token" && req.method === "POST") {
      const grant = url.searchParams.get("grant_type");
      if (grant === "password") {
        const row = (await db.query("select * from auth.users where email = $1", [String(body.email ?? "").trim().toLowerCase()])).rows[0];
        if (!row || !checkPassword(String(body.password ?? ""), row.encrypted_password)) {
          return json(res, 400, { code: "invalid_credentials", error: "invalid_grant", error_description: "Invalid login credentials", msg: "Invalid login credentials" });
        }
        return json(res, 200, session(row));
      }
      if (grant === "refresh_token") {
        const id = refreshTokens.get(body.refresh_token);
        if (!id) return json(res, 400, { code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
        refreshTokens.delete(body.refresh_token);
        const row = (await db.query("select * from auth.users where id = $1", [id])).rows[0];
        return json(res, 200, session(row));
      }
    }
    if (path === "user" && req.method === "GET") {
      const claims = verifyJwt((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""));
      const row = claims && (await db.query("select * from auth.users where id = $1", [claims.sub])).rows[0];
      if (!row) return json(res, 401, { code: "bad_jwt", msg: "invalid JWT" });
      return json(res, 200, userJson(row));
    }
    if (path === "logout") {
      res.writeHead(204, cors);
      return res.end();
    }
    if (path === "settings") return json(res, 200, { external: { email: true, google: false }, disable_signup: false, mailer_autoconfirm: true });
    if (path === ".well-known/jwks.json") return json(res, 200, { keys: [] });
    if (path === "authorize") {
      res.writeHead(400, { ...cors, "content-type": "text/plain" });
      return res.end("Google sign-in isn't available in the local test backend. Use email and password.");
    }
    return json(res, 404, { code: "not_found", msg: `Local auth stand-in has no /${path}` });
  }

  async function storage(req, res, url, path) {
    const pub = /^object\/public\/([^/]+)\/(.+)$/.exec(path);
    if (pub && req.method === "GET") {
      const key = `${pub[1]}/${decodeURIComponent(pub[2])}`;
      const file = files.get(key);
      const bucket = (await db.query("select public from storage.buckets where id = $1", [pub[1]])).rows[0];
      if (!file || !bucket?.public) return json(res, 404, { statusCode: "404", error: "not_found", message: "Object not found" });
      res.writeHead(200, { ...cors, "content-type": file.type, "cache-control": "max-age=60" });
      return res.end(file.bytes);
    }
    const obj = /^object\/([^/]+)(?:\/(.+))?$/.exec(path);
    if (!obj) return json(res, 404, { statusCode: "404", error: "not_found", message: "Unknown storage path" });
    const [, bucketId, rawName] = obj;
    const who = caller(req);
    if ((req.method === "POST" || req.method === "PUT") && rawName) {
      const name = decodeURIComponent(rawName);
      const buf = await readBody(req);
      const ct = req.headers["content-type"] ?? "application/octet-stream";
      const file = ct.startsWith("multipart/form-data") ? multipartFile(buf, ct) : { bytes: buf, type: ct };
      const bucket = (await db.query("select * from storage.buckets where id = $1", [bucketId])).rows[0];
      if (!bucket) return json(res, 404, { statusCode: "404", error: "Bucket not found", message: "Bucket not found" });
      if (bucket.file_size_limit && file.bytes.length > bucket.file_size_limit) {
        return json(res, 413, { statusCode: "413", error: "Payload too large", message: "The object exceeded the maximum allowed size" });
      }
      if (bucket.allowed_mime_types?.length && !bucket.allowed_mime_types.includes(file.type)) {
        return json(res, 415, { statusCode: "415", error: "invalid_mime_type", message: `mime type ${file.type} is not supported` });
      }
      const row = await runAs(db, who, async (tx) =>
        (await tx.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3) returning id", [bucketId, name, JSON.stringify({ mimetype: file.type, size: file.bytes.length })])).rows[0],
      );
      files.set(`${bucketId}/${name}`, file);
      return json(res, 200, { Id: row.id, Key: `${bucketId}/${name}` });
    }
    if (req.method === "DELETE" && !rawName) {
      const { prefixes = [] } = JSON.parse((await readBody(req)).toString() || "{}");
      const rows = await runAs(db, who, async (tx) =>
        (await tx.query("delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name", [bucketId, prefixes])).rows,
      );
      for (const r of rows) files.delete(`${bucketId}/${r.name}`);
      return json(res, 200, rows.map((r) => ({ name: r.name, bucket_id: bucketId })));
    }
    return json(res, 405, { statusCode: "405", error: "method_not_allowed", message: "Not supported by the local stand-in" });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors);
      return res.end();
    }
    try {
      const m = /^\/(rest|auth|storage)\/v1\/(.*)$/.exec(url.pathname);
      if (!m) return json(res, 404, { message: "Local Supabase stand-in: unknown path" });
      if (m[1] === "rest") return await rest(req, res, url, m[2]);
      if (m[1] === "auth") return await auth(req, res, url, m[2]);
      return await storage(req, res, url, m[2]);
    } catch (e) {
      const { status, body } = pgError(e);
      if (log && status >= 500) console.error(e);
      return json(res, status, body);
    }
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  if (log) console.log(`Local Supabase stand-in on ${LOCAL.url} (data is in memory only)`);
  return { db, server, close: () => new Promise((r) => server.close(r)) };
}

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS,HEAD",
  "access-control-expose-headers": "content-range",
};
function json(res, status, body, headers = {}) {
  res.writeHead(status, { ...cors, "content-type": "application/json", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  await startLocalBackend();
}
