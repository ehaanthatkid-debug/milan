// For local testing only: a small stand-in for Stripe's test-mode API, plus
// fake hosted pages for Checkout and Connect onboarding. It sends signed webhooks
// to the site the same way Stripe does, so the real webhook code runs.
//
//   STRIPE_API_BASE=http://127.0.0.1:12111  STRIPE_SECRET_KEY=sk_test_local  STRIPE_WEBHOOK_SECRET=whsec_local
//
// Nothing here talks to Stripe; no real card or account is involved.
import { randomBytes } from "node:crypto";
import http from "node:http";
import Stripe from "stripe";

export const STRIPE_LOCAL = { base: "http://127.0.0.1:12111", secretKey: "sk_test_local_only", webhookSecret: "whsec_local_only" };
const signer = new Stripe(STRIPE_LOCAL.secretKey);

const id = (prefix) => `${prefix}_test_${randomBytes(10).toString("hex")}`;
const now = () => Math.floor(Date.now() / 1000);

/** Stripe's form encoding (a[b][0][c]=1) back into objects. */
function parseForm(body) {
  const out = {};
  for (const [rawKey, value] of new URLSearchParams(body)) {
    const keys = rawKey.split(/\[|\]\[|\]/).filter((k) => k !== "");
    let node = out;
    keys.forEach((k, i) => {
      const last = i === keys.length - 1;
      const nextIsIndex = !last && /^\d+$/.test(keys[i + 1]);
      if (last) node[k] = value;
      else node = node[k] ??= nextIsIndex ? [] : {};
    });
  }
  return out;
}

export function startStripeMock({ port = 12111, site = "http://localhost:3100", log = true } = {}) {
  const accounts = new Map();
  const sessions = new Map();
  const intents = new Map();
  const charges = new Map();
  const customers = new Map();
  const sent = [];

  async function deliver(type, object, extra = {}) {
    const event = { id: id("evt"), object: "event", type, created: now(), livemode: false, data: { object }, ...extra };
    const payload = JSON.stringify(event);
    const header = signer.webhooks.generateTestHeaderString({ payload, secret: STRIPE_LOCAL.webhookSecret });
    const res = await fetch(`${site}/api/stripe/webhook`, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": header }, body: payload });
    sent.push({ type, status: res.status });
    if (log) console.log(`[stripe-mock] webhook ${type} -> ${res.status}`);
    return res.status;
  }

  function chargeFor(pi) {
    let ch = [...charges.values()].find((c) => c.payment_intent === pi.id);
    if (!ch) {
      ch = { id: id("ch"), object: "charge", amount: pi.amount, amount_refunded: 0, payment_intent: pi.id, refunded: false };
      charges.set(ch.id, ch);
    }
    return ch;
  }

  async function payCheckout(session) {
    const amount = session.line_items.reduce((sum, li) => sum + Number(li.price_data.unit_amount) * Number(li.quantity), 0);
    const pi = {
      id: id("pi"),
      object: "payment_intent",
      amount,
      status: "succeeded",
      capture_method: "automatic",
      customer: session.customer ?? null,
      payment_method: id("pm"),
      metadata: session.payment_intent_data?.metadata ?? {},
      transfer_data: session.payment_intent_data?.transfer_data ?? null,
      application_fee_amount: Number(session.payment_intent_data?.application_fee_amount ?? 0),
    };
    intents.set(pi.id, pi);
    chargeFor(pi);
    Object.assign(session, { status: "complete", payment_status: "paid", payment_intent: pi.id, amount_total: amount });
    await deliver("checkout.session.completed", session);
  }

  function page(res, html) {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(`<!doctype html><meta name=viewport content="width=device-width"><body style="font-family:system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem">${html}</body>`);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    let raw = "";
    for await (const c of req) raw += c;
    const body = parseForm(raw);
    const path = url.pathname;
    try {
      // ---- Fake hosted pages ----
      let m = /^\/pay\/([\w]+)$/.exec(path);
      if (m) {
        const s = sessions.get(m[1]);
        if (!s) return page(res, "Unknown checkout");
        if (req.method === "POST") {
          if (url.searchParams.get("action") === "cancel") {
            res.writeHead(303, { location: s.cancel_url });
            return res.end();
          }
          await payCheckout(s);
          res.writeHead(303, { location: s.success_url.replace("{CHECKOUT_SESSION_ID}", s.id) });
          return res.end();
        }
        const total = s.line_items.reduce((sum, li) => sum + Number(li.price_data.unit_amount) * Number(li.quantity), 0);
        return page(
          res,
          `<h1>Test checkout (local)</h1><p>This stands in for Stripe Checkout. No card is charged.</p><ul>${s.line_items
            .map((li) => `<li>${li.quantity} x ${li.price_data.product_data.name}: $${(li.price_data.unit_amount / 100).toFixed(2)}</li>`)
            .join("")}</ul><p><strong id=total>Total $${(total / 100).toFixed(2)}</strong></p><form method=post><button id=pay>Pay with test card 4242</button></form><form method=post action="?action=cancel"><button id=cancel>Back</button></form>`,
        );
      }
      m = /^\/onboard\/([\w]+)$/.exec(path);
      if (m) {
        const acct = accounts.get(m[1]);
        if (req.method === "POST") {
          Object.assign(acct, { charges_enabled: true, payouts_enabled: true, details_submitted: true });
          await deliver("account.updated", acct);
          res.writeHead(303, { location: acct._return_url });
          return res.end();
        }
        return page(res, `<h1>Test payout setup (local)</h1><p>This stands in for Stripe Express onboarding.</p><form method=post><button id=finish>Finish setup with test details</button></form>`);
      }

      // ---- API ----
      if (path === "/v1/accounts" && req.method === "POST") {
        const acct = { id: id("acct"), object: "account", type: "express", email: body.email ?? null, charges_enabled: false, payouts_enabled: false, details_submitted: false, metadata: body.metadata ?? {} };
        accounts.set(acct.id, acct);
        return send(200, acct);
      }
      m = /^\/v1\/accounts\/([\w]+)$/.exec(path);
      if (m && req.method === "GET") return accounts.has(m[1]) ? send(200, accounts.get(m[1])) : send(404, { error: { message: "No such account" } });
      m = /^\/v1\/accounts\/([\w]+)\/login_links$/.exec(path);
      if (m) return send(200, { object: "login_link", url: `${STRIPE_LOCAL.base}/express/${m[1]}` });
      if (path === "/v1/account_links" && req.method === "POST") {
        const acct = accounts.get(body.account);
        acct._return_url = body.return_url;
        return send(200, { object: "account_link", url: `${STRIPE_LOCAL.base}/onboard/${acct.id}`, expires_at: now() + 300 });
      }
      if (path === "/v1/customers" && req.method === "POST") {
        const c = { id: id("cus"), object: "customer", email: body.email ?? null };
        customers.set(c.id, c);
        return send(200, c);
      }
      if (path === "/v1/checkout/sessions" && req.method === "POST") {
        const s = { ...body, id: id("cs"), object: "checkout.session", status: "open", payment_status: "unpaid", payment_intent: null, livemode: false };
        s.url = `${STRIPE_LOCAL.base}/pay/${s.id}`;
        sessions.set(s.id, s);
        return send(200, s);
      }
      m = /^\/v1\/checkout\/sessions\/([\w]+)(\/expire)?$/.exec(path);
      if (m) {
        const s = sessions.get(m[1]);
        if (!s) return send(404, { error: { message: "No such session" } });
        if (m[2] && req.method === "POST") {
          s.status = "expired";
          await deliver("checkout.session.expired", s);
        }
        return send(200, s);
      }
      if (path === "/v1/refunds" && req.method === "POST") {
        const pi = intents.get(body.payment_intent);
        if (!pi) return send(404, { error: { message: "No such payment_intent" } });
        const ch = chargeFor(pi);
        const amount = Number(body.amount ?? ch.amount - ch.amount_refunded);
        if (amount > ch.amount - ch.amount_refunded) return send(400, { error: { message: "Refund exceeds remaining amount" } });
        ch.amount_refunded += amount;
        ch.refunded = ch.amount_refunded >= ch.amount;
        const refund = { id: id("re"), object: "refund", amount, payment_intent: pi.id, status: "succeeded", metadata: body.metadata ?? {} };
        setTimeout(() => deliver("charge.refunded", { ...ch }), 50);
        return send(200, refund);
      }
      if (path === "/v1/payment_intents" && req.method === "POST") {
        const manual = body.capture_method === "manual";
        const pi = {
          id: id("pi"),
          object: "payment_intent",
          amount: Number(body.amount),
          amount_capturable: manual ? Number(body.amount) : 0,
          capture_method: body.capture_method ?? "automatic",
          status: manual ? "requires_capture" : "succeeded",
          customer: body.customer ?? null,
          payment_method: body.payment_method ?? null,
          metadata: body.metadata ?? {},
          transfer_data: body.transfer_data ?? null,
        };
        intents.set(pi.id, pi);
        setTimeout(() => deliver(manual ? "payment_intent.amount_capturable_updated" : "payment_intent.succeeded", { ...pi }), 50);
        return send(200, pi);
      }
      m = /^\/v1\/payment_intents\/([\w]+)(?:\/(cancel|capture))?$/.exec(path);
      if (m) {
        const pi = intents.get(m[1]);
        if (!pi) return send(404, { error: { message: "No such payment_intent" } });
        if (m[2] === "cancel") {
          Object.assign(pi, { status: "canceled", amount_capturable: 0, cancellation_reason: body.cancellation_reason ?? "requested_by_customer" });
          setTimeout(() => deliver("payment_intent.canceled", { ...pi }), 50);
        } else if (m[2] === "capture") {
          Object.assign(pi, { status: "succeeded", amount_received: Number(body.amount_to_capture ?? pi.amount), amount_capturable: 0 });
          setTimeout(() => deliver("payment_intent.succeeded", { ...pi }), 50);
        }
        return send(200, pi);
      }
      m = /^\/v1\/checkout\/sessions$/.exec(path);
      return send(404, { error: { message: `Local Stripe stand-in has no ${req.method} ${path}` } });
    } catch (e) {
      console.error(e);
      return send(500, { error: { message: String(e.message) } });
    }
  });
  server.listen(port, "127.0.0.1", () => log && console.log(`Local Stripe stand-in on ${STRIPE_LOCAL.base}`));
  return { server, sessions, intents, accounts, sent, deliver, close: () => new Promise((r) => server.close(r)) };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  startStripeMock({ site: process.env.SITE ?? "http://localhost:3100" });
}
