import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Per-visitor and per-email limits for the sign-up, login and password-reset
 * flows, stored in public.rate_limits (service role only). Supabase Auth's own
 * limits see the app server's IP for every visitor, so they cannot tell
 * visitors apart; these can.
 */
export const LIMITS = {
  signup_ip: { window: 3600, max: 5 },
  login_ip: { window: 600, max: 20 },
  login_email: { window: 900, max: 8 },
  reset_ip: { window: 3600, max: 10 },
  reset_email: { window: 3600, max: 3 },
  admin_login_ip: { window: 900, max: 10 },
  // Explore-page visit counter (/api/track/explore); browsers send at most one a day.
  track_ip: { window: 3600, max: 30 },
  // Live referral-code check on the sign-up form (as the visitor types).
  ref_check_ip: { window: 600, max: 60 },
} as const;
export type LimitName = keyof typeof LIMITS;

export const RATE_LIMITED = "ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่";

/** The visitor's IP as set by the hosting proxy (Vercel overwrites x-forwarded-for). */
export async function clientIp() {
  const h = await headers();
  return (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
}

// Keys are hashed so the table never stores raw IPs or emails.
const digest = (s: string) => createHash("sha256").update(`${process.env.RATE_LIMIT_SALT ?? "sc"}:${s}`).digest("hex").slice(0, 40);

/** True when every listed limit still has room. Each call counts as one attempt. */
export async function withinLimits(checks: [LimitName, string][]): Promise<boolean> {
  let admin;
  try { admin = createAdminClient(); } catch {
    console.warn("[rate-limit] SUPABASE_SECRET_KEY missing; limits not enforced");
    return true;
  }
  const results = await Promise.all(checks.map(async ([name, subject]) => {
    const { window, max: base } = LIMITS[name];
    // Per-IP limits can be raised for automated test runs, where every visitor shares one IP.
    const max = name.endsWith("_ip") ? base * Math.max(1, Number(process.env.RATE_LIMIT_IP_SCALE) || 1) : base;
    const { data, error } = await admin.rpc("rate_limit_hit", { p_key: `${name}:${digest(subject.toLowerCase())}`, p_window_seconds: window, p_max: max });
    // Fail open on a storage error (e.g. migration not applied yet) so logins keep working.
    if (error) { console.error("[rate-limit]", error.message); return true; }
    return data === true;
  }));
  return results.every(Boolean);
}
