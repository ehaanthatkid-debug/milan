import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Transactional email through Resend. Milan only emails people with an
 * account, about their own activity: no marketing, no outreach. Every send is
 * logged. Until RESEND_API_KEY and EMAIL_FROM are set, nothing is sent and
 * the email is logged as "skipped".
 */

export type EmailContent = {
  subject: string;
  /** Paragraphs of plain text. */
  lines: string[];
  cta?: { label: string; path: string };
};

export function siteBase() {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function emailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function render(content: EmailContent, name: string) {
  const base = siteBase();
  const greeting = name ? `Hi ${name.split(" ")[0]},` : "Hi,";
  const button = content.cta
    ? `<p style="margin:28px 0"><a href="${base}${content.cta.path}" style="background:#7A1230;color:#FBF6EE;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;display:inline-block">${escape(content.cta.label)}</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#FBF6EE;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#2B1810">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
<p style="font-family:Georgia,serif;font-size:26px;color:#7A1230;margin:0 0 24px">Milan</p>
<p style="font-size:16px;line-height:1.6;margin:0 0 14px">${escape(greeting)}</p>
${content.lines.map((l) => `<p style="font-size:16px;line-height:1.6;margin:0 0 14px">${escape(l)}</p>`).join("")}
${button}
<p style="font-size:12px;line-height:1.5;color:#8A7365;margin-top:36px;border-top:1px solid #E7D9C4;padding-top:16px">You're getting this because of activity on your Milan account. Milan doesn't send marketing email.</p>
</div></body></html>`;
  const text = [greeting, "", ...content.lines.flatMap((l) => [l, ""]), content.cta ? `${content.cta.label}: ${base}${content.cta.path}` : "", "", "You're getting this because of activity on your Milan account."].join("\n");
  return { html, text };
}

/**
 * Emails one account holder. Never throws: a failed email must not break a
 * payment or booking. `relatedId` makes the send happen at most once.
 */
export async function sendEmail({ userId, template, relatedId, content }: { userId: string; template: string; relatedId?: string; content: EmailContent }) {
  try {
    const db = createAdminClient();
    const { data: profile } = await db.from("profiles").select("email, display_name").eq("id", userId).maybeSingle();
    if (!profile?.email) return "no-recipient";

    // Claim the send first so retries and duplicate calls don't double-send.
    const status = emailConfigured() ? "sent" : "skipped";
    const { data: logRow, error: claimErr } = await db
      .from("email_log")
      .insert({ to_user_id: userId, template, related_id: relatedId ?? null, subject: content.subject, status })
      .select("id")
      .single();
    if (claimErr) return claimErr.code === "23505" ? "duplicate" : "log-failed";

    if (!emailConfigured()) {
      console.info(`[email skipped: no RESEND_API_KEY] ${template} to user ${userId}: ${content.subject}`);
      return "skipped";
    }
    const { html, text } = render(content, profile.display_name);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [profile.email], subject: content.subject, html, text, ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}) }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    await db
      .from("email_log")
      .update(res.ok ? { provider_id: body.id ?? null } : { status: "failed", error: (body.message ?? String(res.status)).slice(0, 500) })
      .eq("id", logRow.id);
    return res.ok ? "sent" : "failed";
  } catch (e) {
    console.error("Email failed", template, e);
    return "failed";
  }
}
