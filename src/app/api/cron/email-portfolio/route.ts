import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured } from "@/lib/email/send";
import { runPortfolioInvites } from "@/lib/email/jobs";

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
 * Afternoon email (Vercel Cron, 17:00 Asia/Bangkok): invites students whose
 * portfolio is still private to fill it in and make it public, so others can
 * find them and invite them to teams. Each student gets it at most once every
 * 14 days, never in their first 3 days, and never once the portfolio is public.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!emailConfigured()) return Response.json({ skipped: "RESEND_API_KEY not set" });
  try {
    const summary = await runPortfolioInvites(createAdminClient());
    return Response.json({ ok: true, summary });
  } catch (e) {
    console.error("[cron email-portfolio]", (e as Error).message);
    return Response.json({ ok: false }, { status: 500 });
  }
}
