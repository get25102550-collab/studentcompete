import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady } from "@/lib/question-bank/db";
import { runCalibration } from "@/lib/question-bank/calibration-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(given), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily scheduled analysis (Vercel Cron). Computes deterministic item statistics
 * and rule-based recommendations only; it never calls AI and never changes a
 * published question.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!(await bankReady())) return Response.json({ skipped: "question bank not installed" });
  try {
    const summary = await runCalibration(createAdminClient(), "scheduled", null);
    return Response.json({ ok: true, summary });
  } catch (e) {
    console.error("[cron calibration]", (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
}
