import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured } from "@/lib/email/send";
import { runDailyDigest } from "@/lib/email/jobs";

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
 * Daily email (Vercel Cron, 18:00 Asia/Bangkok): new competitions, camps and
 * recruiting teams that match each student's interests. Only students with
 * something new get an email; nothing is sent twice.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!emailConfigured()) return Response.json({ skipped: "RESEND_API_KEY not set" });
  try {
    const summary = await runDailyDigest(createAdminClient());
    return Response.json({ ok: true, summary });
  } catch (e) {
    console.error("[cron email-daily]", (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
}
