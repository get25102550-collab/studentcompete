import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/gemini";
import { findNewCompetitionPages, importCompetitionPage } from "@/lib/competitions/discovery";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(given), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Buddhist-era year, e.g. 2569 for 2026. */
const thaiYear = (d = new Date()) => d.getUTCFullYear() + 543;

/** Topics searched in rotation, two a day, so a week covers every area. */
const TOPICS = [
  "การแข่งขันสำหรับนักเรียนมัธยม",
  "การแข่งขันสำหรับนักศึกษามหาวิทยาลัย",
  "ประกวดนวัตกรรม วิทยาศาสตร์ โครงงาน",
  "แข่งขันเขียนโปรแกรม AI หุ่นยนต์ แฮกกาธอน",
  "ประกวดแผนธุรกิจ สตาร์ทอัพ",
  "แข่งขันคณิตศาสตร์ โอลิมปิกวิชาการ",
  "ประกวดศิลปะ ออกแบบ หนังสั้น ภาพถ่าย",
  "แข่งขันภาษาอังกฤษ สุนทรพจน์ โต้วาที เรียงความ",
  "ประกวดด้านสิ่งแวดล้อม ความยั่งยืน สังคม",
  "แข่งขันดิจิทัล ไซเบอร์ซีเคียวริตี้ ดาต้า",
] as const;
const PER_DAY = 2;
const PER_TOPIC = 5;
const AI_LIMIT = 60; // AI calls per hour for the job (well above one run's ~14 calls)

/**
 * Daily scheduled discovery (Vercel Cron, 08:00 Asia/Bangkok). Uses the same
 * search and page-reading logic as the admin's "ค้นหาการแข่งขันใหม่บนเว็บ" and
 * "นำเข้าจาก URL" buttons. Every find is saved as a *pending* import that an
 * admin approves in /admin/import; nothing is published automatically.
 * Pages already in the system (competitions, or imports that are pending,
 * approved or rejected) are skipped.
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

  const day = Math.floor(Date.now() / 86_400_000);
  const topics = Array.from({ length: PER_DAY }, (_, i) => TOPICS[(day * PER_DAY + i) % TOPICS.length]);
  const year = thaiYear();
  const report: { query: string; found?: number; added: string[]; skipped: number; failed: number; error?: string }[] = [];

  for (const topic of topics) {
    if (Date.now() - started > 200_000) break;
    const query = `${topic} ปี ${year}`;
    const entry = { query, added: [] as string[], skipped: 0, failed: 0 } as (typeof report)[number];
    report.push(entry);
    const found = await findNewCompetitionPages(db, actor, query, "any", PER_TOPIC, { aiDb: db, rateLimit: AI_LIMIT, skipRejected: true });
    if (!found.ok) { entry.error = found.reason; if (found.reason === "rate_limited" || found.reason === "not_configured") break; continue; }
    entry.found = found.targets.length;
    for (const url of found.targets) {
      if (Date.now() - started > 240_000) break;
      const r = await importCompetitionPage(db, null, url, "search", `อัตโนมัติ: ${query}`, { aiUserId: actor, aiDb: db, rateLimit: AI_LIMIT, isKnown: found.isKnown });
      if (r.ok) { entry.added.push(r.title); found.remember(url, r.title); found.remember(r.url, r.title); }
      else if ("duplicate" in r) entry.skipped++;
      else entry.failed++;
    }
  }

  const added = report.reduce((n, r) => n + r.added.length, 0);
  if (added > 0 && admins?.length) {
    await db.from("notifications").insert(admins.map((a) => ({
      user_id: a.user_id, kind: "competition_import",
      title: `พบการแข่งขันใหม่ ${added} รายการ รอตรวจสอบ`,
      body: "ระบบค้นหาอัตโนมัติประจำวันพบการแข่งขันใหม่ ตรวจสอบและอนุมัติก่อนแสดงให้นักเรียนเห็น",
      link: "/admin/import",
    })));
  }
  console.log("[cron discover-competitions]", JSON.stringify({ added, report }));
  return Response.json({ ok: true, added, report });
}
