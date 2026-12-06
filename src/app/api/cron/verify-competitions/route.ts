import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/gemini";
import { runVerificationBatch } from "@/lib/competitions/verify";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && same(req.headers.get("authorization") ?? "", `Bearer ${secret}`);
}

/**
 * Daily check of competition data against posters and attached links
 * (lib/competitions/verify.ts). Checks competitions that are new, edited since
 * their last check, or not checked for 30 days. Results show on /admin/verify.
 * Scheduled four times a night (00:00–03:00 Asia/Bangkok, see vercel.json) so a
 * large backlog clears in one night; runs with nothing to check end at once.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!aiConfigured()) return Response.json({ skipped: "GEMINI_API_KEY not set" });
  const db = createAdminClient();
  const { data: admins } = await db.from("app_admins").select("user_id").order("created_at");
  const actor = admins?.[0]?.user_id;
  if (!actor) return Response.json({ skipped: "no admin account" });
  const max = Math.min(12, Math.max(1, Number(new URL(req.url).searchParams.get("max")) || 12));
  try {
    const summary = await runVerificationBatch(db, { userId: actor, db, rateLimit: 300 }, { max, budgetMs: 220_000 });
    console.log("[cron verify-competitions]", JSON.stringify(summary));
    return Response.json({ ok: true, ...summary });
  } catch (e) {
    console.error("[cron verify-competitions]", (e as Error).message);
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
