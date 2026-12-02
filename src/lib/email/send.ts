import "server-only";
import type { Rendered } from "./templates";

/**
 * Sending through Resend's HTTP API (no SDK needed).
 *
 *   RESEND_API_KEY  server-only key with "Sending access"
 *   EMAIL_FROM      e.g. "StudentCompete <noreply@studentcompete.online>" (domain verified in Resend)
 *   EMAIL_REPLY_TO  optional
 *
 * Without RESEND_API_KEY nothing is sent: every call returns { ok:false, skipped:true }
 * so local development and preview deployments never email real students.
 */
export const emailConfigured = () => !!process.env.RESEND_API_KEY;

const FROM = () => process.env.EMAIL_FROM || "StudentCompete <noreply@studentcompete.online>";
const API = "https://api.resend.com";

export type Outgoing = Rendered & { to: string; unsubscribeUrl?: string; oneClickUrl?: string; tag: string };
export type SendResult = { ok: true; id: string } | { ok: false; skipped?: boolean; error: string };

function payload(m: Outgoing) {
  const headers: Record<string, string> = {};
  if (m.oneClickUrl) {
    // RFC 8058 one-click unsubscribe: Gmail / Apple Mail show an "Unsubscribe" button.
    headers["List-Unsubscribe"] = `<${m.oneClickUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  return {
    from: FROM(), to: [m.to], subject: m.subject, html: m.html, text: m.text,
    ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
    headers, tags: [{ name: "kind", value: m.tag }],
  };
}

async function post(path: string, body: unknown, attempt = 0): Promise<Response> {
  const res = await fetch(API + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  // Resend allows a few requests per second; wait and retry when throttled.
  if ((res.status === 429 || res.status >= 500) && attempt < 3) {
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    return post(path, body, attempt + 1);
  }
  return res;
}

export async function sendEmail(m: Outgoing): Promise<SendResult> {
  if (!emailConfigured()) return { ok: false, skipped: true, error: "RESEND_API_KEY not set" };
  try {
    const res = await post("/emails", payload(m));
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    return res.ok && data.id ? { ok: true, id: data.id } : { ok: false, error: data.message ?? `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Send many emails, up to 100 per API call, one call at a time. Results are in input order. */
export async function sendMany(messages: Outgoing[]): Promise<SendResult[]> {
  if (!emailConfigured()) return messages.map(() => ({ ok: false, skipped: true, error: "RESEND_API_KEY not set" }));
  const out: SendResult[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await post("/emails/batch", chunk.map(payload));
      const data = (await res.json().catch(() => ({}))) as { data?: { id: string }[]; message?: string };
      if (res.ok && data.data?.length === chunk.length) out.push(...data.data.map((d) => ({ ok: true as const, id: d.id })));
      else out.push(...chunk.map(() => ({ ok: false as const, error: data.message ?? `HTTP ${res.status}` })));
    } catch (e) {
      out.push(...chunk.map(() => ({ ok: false as const, error: (e as Error).message })));
    }
    if (i + 100 < messages.length) await new Promise((r) => setTimeout(r, 600));
  }
  return out;
}
