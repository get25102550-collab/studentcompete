import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured } from "@/lib/email/send";
import { runDailyDigest, runInterestTeams, runSavedTeamCatchUp } from "@/lib/email/jobs";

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
 * Daily email (Vercel Cron, 09:00 Asia/Bangkok): new competitions, camps and
 * recruiting teams that match each student's interests. Only students with
 * something new get an email; nothing is sent twice. Also re-tries "new team
 * for a competition you saved" emails that did not go out when the team was created,
 * and sends "a team is recruiting for a competition that matches your interests"
 * for recruiting teams nobody has told the student about yet.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!emailConfigured()) return Response.json({ skipped: "RESEND_API_KEY not set" });
  try {
    const db = createAdminClient();
    const savedTeams = await runSavedTeamCatchUp(db).catch((e) => ({ error: (e as Error).message }));
    // Before the digest, so a team a student hears about here is not repeated there.
    const interestTeams = await runInterestTeams(db).catch((e) => ({ error: (e as Error).message }));
    const summary = await runDailyDigest(db);
    return Response.json({ ok: true, summary, savedTeams, interestTeams });
  } catch (e) {
    console.error("[cron email-daily]", (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
}
