import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/gemini";
import { runVerificationBatch } from "@/lib/competitions/verify";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/**
 * Vercel Cron sends CRON_SECRET as a Bearer token. VERIFY_RUN_TOKEN (optional,
 * at least 24 characters) lets a one-off run be started from a plain link
 * (?token=...); remove the variable afterwards to turn that off.
 */
function authorized(req: Request) {
  const given = req.headers.get("authorization") ?? "";
  if (process.env.CRON_SECRET && same(given, `Bearer ${process.env.CRON_SECRET}`)) return true;
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const runToken = process.env.VERIFY_RUN_TOKEN ?? "";
  return runToken.length >= 24 && same(token, runToken);
}

/**
 * Daily check of competition data against posters and attached links
 * (lib/competitions/verify.ts). Checks competitions that are new, edited since
 * their last check, or not checked for 30 days. Results show on /admin/verify.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!aiConfigured()) return Response.json({ skipped: "GEMINI_API_KEY not set" });
  const db = createAdminClient();
  const { data: admins } = await db.from("app_admins").select("user_id").order("created_at");
  const actor = admins?.[0]?.user_id;
  if (!actor) return Response.json({ skipped: "no admin account" });
  const max = Math.min(12, Math.max(1, Number(new URL(req.url).searchParams.get("max")) || 8));
  try {
    const summary = await runVerificationBatch(db, { userId: actor, db, rateLimit: 300 }, { max, budgetMs: 220_000 });
    console.log("[cron verify-competitions]", JSON.stringify(summary));
    return Response.json({ ok: true, ...summary });
  } catch (e) {
    console.error("[cron verify-competitions]", (e as Error).message);
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
