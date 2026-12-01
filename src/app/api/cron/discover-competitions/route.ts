import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/gemini";
import { importCompetitionPage, knownCompetitions } from "@/lib/competitions/discovery";
import { readLeads } from "@/lib/competitions/sources";
import { analyseMissingSkills } from "@/lib/data/ai-competition-skills";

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
 * Daily scheduled discovery (Vercel Cron, 08:00 Asia/Bangkok). Reads new
 * competition links from the leads file (lib/competitions/sources.ts, filled
 * each morning by a scheduled web search), skips links already in the system,
 * then reads each new page with the same AI extraction as the admin's
 * "นำเข้าจาก URL" button. Finds are saved as *pending* imports that an admin
 * approves in /admin/import; nothing is published automatically. Pages that
 * are not competitions or already closed are stored as rejected so they are
 * not read again; pages that fail for a passing reason are retried next day.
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

  const leads = await readLeads();
  if (!leads.ok) {
    console.error("[cron discover-competitions] leads:", leads.error);
    return Response.json({ ok: false, error: `leads: ${leads.error}` }, { status: 502 });
  }
  const { isKnown, remember } = await knownCompetitions(db, ["pending", "approved", "rejected", "failed"]);
  const fresh = leads.leads.filter((l) => !isKnown(l.url, l.title));
  const todo = fresh.slice(0, MAX_PAGES);

  const added: string[] = [];
  let skipped = 0, closed = 0, failed = 0, stopped: string | undefined;
  for (const [n, lead] of todo.entries()) {
    if (Date.now() - started > 240_000) { stopped = "time"; break; }
    if (n > 0) await new Promise((r) => setTimeout(r, GAP_MS));
    const r = await importCompetitionPage(db, null, lead.url, "search", "อัตโนมัติ: ค้นหาประจำวัน", { aiUserId: actor, aiDb: db, rateLimit: AI_LIMIT, isKnown, auto: true });
    if (r.ok) { added.push(r.title); remember(lead.url, r.title); remember(r.url, r.title); }
    else if ("duplicate" in r) skipped++;
    else if ("closed" in r) closed++;
    else {
      failed++;
      console.warn("[cron discover-competitions] read failed:", lead.url, r.error);
      if ("reason" in r && (r.reason === "rate_limited" || r.reason === "not_configured")) { stopped = r.reason; break; }
    }
  }
  // Then make sure published competitions with no listed skills have AI suggestions on their pages.
  const skills = stopped ? { analysed: 0, left: -1, restored: 0 } : await analyseMissingSkills(db, 6, GAP_MS);
  const summary = { skills, leads: leads.leads.length, new: fresh.length, added, skipped, closed, failed, waiting: fresh.length - todo.length, stopped };

  if (added.length > 0 && admins?.length) {
    await db.from("notifications").insert(admins.map((a) => ({
      user_id: a.user_id, kind: "competition_import",
      title: `พบการแข่งขันใหม่ ${added.length} รายการ รอตรวจสอบ`,
      body: "ระบบค้นหาอัตโนมัติประจำวันพบการแข่งขันใหม่ ตรวจสอบและอนุมัติก่อนแสดงให้นักเรียนเห็น",
      link: "/admin/import",
    })));
  }
  console.log("[cron discover-competitions]", JSON.stringify(summary));
  return Response.json({ ok: true, ...summary });
}
