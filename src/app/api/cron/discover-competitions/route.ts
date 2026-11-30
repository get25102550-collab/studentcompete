import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/gemini";
import { importCompetitionPage, knownCompetitions } from "@/lib/competitions/discovery";
import { COMPETITION_SOURCES, readListing } from "@/lib/competitions/sources";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(given), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

const MAX_PAGES = 8;   // AI page reads per run (fits a free-tier Gemini key)
const AI_LIMIT = 60;   // AI calls per hour for the job
const GAP_MS = 4_000;  // pause between AI calls, to stay under free-tier per-minute limits

/**
 * Daily scheduled discovery (Vercel Cron, 08:00 Asia/Bangkok). Reads public
 * Thai competition listings (lib/competitions/sources.ts) without AI, skips
 * pages already in the system, then reads each new page with the same AI
 * extraction as the admin's "นำเข้าจาก URL" button. Finds are saved as
 * *pending* imports that an admin approves in /admin/import; nothing is
 * published automatically. Pages that are not competitions or already closed
 * are stored as rejected so they are not read again.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!aiConfigured()) return Response.json({ skipped: "GEMINI_API_KEY not set" });
  const started = Date.now();
  const db = createAdminClient();

  // AI usage is logged and rate-limited against a real account: the first admin.
  const { data: admins } = await db.from("app_admins").select("user_id").order("created_at");
  const actor = admins?.[0]?.user_id;
  if (!actor) return Response.json({ skipped: "no admin account" });

  const { isKnown, remember } = await knownCompetitions(db, ["pending", "approved", "rejected", "failed"]);
  const listings = await Promise.all(COMPETITION_SOURCES.map(async (s) => ({ source: s, res: await readListing(s) })));
  const report = listings.map(({ source, res }) => ({ source: source.name, listed: res.ok ? res.links.length : 0, error: res.ok ? undefined : res.error, added: [] as string[], skipped: 0, failed: 0 }));

  // Take new links from every source in turn, so each one gets a share of the day's reads.
  const queues = listings.map(({ res }) => (res.ok ? res.links.filter((l) => !isKnown(l.url, l.title)) : []));
  const todo: { i: number; url: string }[] = [];
  for (let round = 0; todo.length < MAX_PAGES && queues.some((q) => q.length > round); round++) {
    queues.forEach((q, i) => { if (q[round] && todo.length < MAX_PAGES) todo.push({ i, url: q[round].url }); });
  }

  let stopped: string | undefined;
  for (const [n, { i, url }] of todo.entries()) {
    if (Date.now() - started > 240_000) { stopped = "time"; break; }
    if (n > 0) await new Promise((r) => setTimeout(r, GAP_MS));
    const r = await importCompetitionPage(db, null, url, "search", `อัตโนมัติ: ${report[i].source}`, { aiUserId: actor, aiDb: db, rateLimit: AI_LIMIT, isKnown, auto: true });
    if (r.ok) { report[i].added.push(r.title); remember(url, r.title); remember(r.url, r.title); }
    else if ("duplicate" in r) report[i].skipped++;
    else {
      report[i].failed++;
      if ("reason" in r && (r.reason === "rate_limited" || r.reason === "not_configured")) { stopped = r.reason; break; }
    }
  }
  const waiting = queues.reduce((n, q) => n + q.length, 0) - todo.length;

  const added = report.reduce((n, r) => n + r.added.length, 0);
  if (added > 0 && admins?.length) {
    await db.from("notifications").insert(admins.map((a) => ({
      user_id: a.user_id, kind: "competition_import",
      title: `พบการแข่งขันใหม่ ${added} รายการ รอตรวจสอบ`,
      body: "ระบบค้นหาอัตโนมัติประจำวันพบการแข่งขันใหม่ ตรวจสอบและอนุมัติก่อนแสดงให้นักเรียนเห็น",
      link: "/admin/import",
    })));
  }
  console.log("[cron discover-competitions]", JSON.stringify({ added, waiting, stopped, report }));
  return Response.json({ ok: true, added, waiting, stopped, report });
}
