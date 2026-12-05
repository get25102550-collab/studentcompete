import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured } from "@/lib/email/send";
import { runReferralInvites } from "@/lib/email/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(given), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Evening email (Vercel Cron, 18:00 Asia/Bangkok): invites students to bring
 * friends (referral link and code). Each student gets it at most once every
 * 45 days, never in their first week, and not after 3 successful referrals.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!emailConfigured()) return Response.json({ skipped: "RESEND_API_KEY not set" });
  try {
    const summary = await runReferralInvites(createAdminClient());
    return Response.json({ ok: true, summary });
  } catch (e) {
    console.error("[cron email-referral]", (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
}
