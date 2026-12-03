import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured } from "@/lib/email/send";
import { runSavedCompetitionReminders } from "@/lib/email/jobs";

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
 * Afternoon email (Vercel Cron, 14:00 Asia/Bangkok): invites students who
 * saved a competition but have no team yet to form or join one. Each student
 * gets it at most once every 10 days, and only while a saved competition is open.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!emailConfigured()) return Response.json({ skipped: "RESEND_API_KEY not set" });
  try {
    const summary = await runSavedCompetitionReminders(createAdminClient());
    return Response.json({ ok: true, summary });
  } catch (e) {
    console.error("[cron email-team-reminder]", (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
}
