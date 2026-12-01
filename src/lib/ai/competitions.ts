import "server-only";
import { z } from "zod";
import { generateGroundedText, generateStructured, type AiDb, type AiFailure } from "./gemini";
import { COMP_CATEGORIES } from "@/lib/options";
import type { Domain } from "@/lib/data/skills";
import { docPreamble } from "@/lib/admin-doc-import";
import { DOC_IMPORT_LIMITS } from "@/lib/doc-import-limits";

/* ---------------------------------------------------------------------------
   Skill analysis: which catalog skills (and levels) a competition needs, plus
   up to 3 skills the catalog is missing. Everything is a suggestion that an
   admin approves before it affects readiness.
   ------------------------------------------------------------------------- */

const reason = z.string().min(1).max(300);
export const skillAnalysisSchema = z.object({
  skills: z.array(z.object({ code: z.string().min(1).max(60), required_level: z.number().int().min(1).max(4), reason })).max(8),
  new_skills: z.array(z.object({
    domain_code: z.string().min(1).max(40),
    name_th: z.string().min(2).max(120),
    name_en: z.string().min(2).max(120),
    description_th: z.string().max(300),
    required_level: z.number().int().min(1).max(4),
    reason,
  })).max(3),
});
export type SkillAnalysis = z.infer<typeof skillAnalysisSchema>;

export type CompetitionForAi = {
  title: string; organizer: string; category: string; description?: string | null;
  eligibility_levels?: string[]; eligibility_note?: string | null; format?: string; team_size_min?: number | null; team_size_max?: number | null;
};

function catalogInput(domains: Domain[]) {
  return domains.map((d) => ({ domain_code: d.code, domain: d.name_en, skills: d.skills.map((s) => ({ code: s.code, name: s.name_en, name_th: s.name_th })) }));
}

const LEVEL_GUIDE = "ระดับ 1 = เริ่มต้น (รู้จักพื้นฐาน), 2 = พื้นฐาน (ทำงานง่าย ๆ ได้เอง), 3 = ปานกลาง (ทำโปรเจกต์จริงได้), 4 = ขั้นสูง (แก้ปัญหาซับซ้อน ชี้นำคนอื่นได้)";

const ANALYSIS_INSTRUCTION = `วิเคราะห์การแข่งขันใน INPUT.competition แล้วเลือกทักษะจาก INPUT.catalog ที่ผู้เข้าแข่งขันควรมี พร้อมระดับขั้นต่ำที่ควรมีเพื่อแข่งได้อย่างมีโอกาส
- skills: ใช้ code จาก catalog เท่านั้น เลือก 2–6 ทักษะที่เกี่ยวข้องจริง เรียงจากสำคัญที่สุด
- ${LEVEL_GUIDE} ให้สอดคล้องกับระดับผู้สมัคร (มัธยมมักไม่เกิน 2–3)
- reason: เหตุผลสั้น ๆ 1 ประโยคที่อิงข้อมูลการแข่งขัน
- new_skills: เสนอเฉพาะเมื่อการแข่งขันต้องใช้ทักษะสำคัญที่ catalog ไม่มีเลย (ไม่เกิน 3) domain_code ต้องเป็นค่าจาก catalog ถ้าไม่มีให้ส่ง []
- ห้ามแต่งข้อมูลการแข่งขันที่ไม่มีใน INPUT`;

/** Validate AI output against the real catalog; drop unknown codes and duplicates. */
function cleanAnalysis(a: SkillAnalysis, domains: Domain[]) {
  const byCode = new Map(domains.flatMap((d) => d.skills).map((s) => [s.code, s]));
  const domainByCode = new Map(domains.map((d) => [d.code, d]));
  const names = new Set(domains.flatMap((d) => d.skills).flatMap((s) => [s.name_en.toLowerCase(), s.name_th]));
  const seen = new Set<number>();
  const skills = a.skills.flatMap((s) => {
    const sk = byCode.get(s.code);
    if (!sk || seen.has(sk.id)) return [];
    seen.add(sk.id);
    return [{ skill_id: sk.id, required_level: s.required_level, reason: s.reason }];
  });
  const newSkills = a.new_skills.flatMap((n) => {
    const d = domainByCode.get(n.domain_code);
    if (!d || names.has(n.name_en.toLowerCase()) || names.has(n.name_th)) return [];
    names.add(n.name_en.toLowerCase());
    return [{ new_domain_id: d.id, new_name_th: n.name_th, new_name_en: n.name_en, new_description_th: n.description_th || null, required_level: n.required_level, reason: n.reason }];
  });
  return { skills, newSkills };
}
export type CleanSuggestions = ReturnType<typeof cleanAnalysis>;

export async function analyzeCompetitionSkills(userId: string, competition: CompetitionForAi, domains: Domain[], rateLimit?: number, db?: AiDb):
  Promise<{ ok: true; data: CleanSuggestions; model: string } | { ok: false; reason: AiFailure }> {
  const res = await generateStructured({
    userId, feature: "competition_skills", schema: skillAnalysisSchema, instruction: ANALYSIS_INSTRUCTION, rateLimit, db,
    input: { competition, catalog: catalogInput(domains) },
  });
  if (!res.ok) return res;
  return { ok: true, data: cleanAnalysis(res.data, domains), model: res.model };
}

/* ---------------------------------------------------------------------------
   Extraction: read a competition web page and fill the competition form.
   ------------------------------------------------------------------------- */

const extractionSchemaFor = (categories: string[]) => z.object({
  is_competition: z.boolean(),
  title: z.string().max(200),
  organizer: z.string().max(200),
  category: z.enum((categories.length ? categories : COMP_CATEGORIES) as [string, ...string[]]),
  description: z.string().max(2000),
  deadline: z.string().max(10),
  starts_on: z.string().max(10),
  eligibility_levels: z.array(z.enum(["high_school", "university"])).max(2),
  min_year: z.number().int().min(0).max(8),
  max_year: z.number().int().min(0).max(8),
  eligibility_note: z.string().max(500),
  format: z.enum(["individual", "team", "either"]),
  team_size_min: z.number().int().min(0).max(20),
  team_size_max: z.number().int().min(0).max(20),
  location_type: z.enum(["online", "onsite", "hybrid"]),
  location: z.string().max(200),
  official_url: z.string().max(500),
  analysis: skillAnalysisSchema,
});

const EXTRACT_INSTRUCTION = `INPUT.page คือข้อความจากหน้าเว็บ (INPUT.url) อ่านแล้วกรอกข้อมูลการแข่งขันตามโครงสร้างที่กำหนด
- is_competition: false ถ้าหน้านี้ไม่ใช่ประกาศการแข่งขัน/โครงการประกวดสำหรับนักเรียนหรือนักศึกษา
- ใช้เฉพาะข้อมูลที่หน้าเว็บระบุไว้ ถ้าไม่มีให้ใส่ "" (ข้อความ) หรือ 0 (ตัวเลข) ห้ามเดา
- วันที่เป็นรูปแบบ YYYY-MM-DD (แปลงปี พ.ศ. เป็น ค.ศ. โดยลบ 543) deadline = วันปิดรับสมัคร starts_on = วันเริ่มแข่ง
- description: สรุปเป็นภาษาไทย 3–6 ประโยค รวมหัวข้อ รูปแบบการแข่ง และรางวัล (ถ้ามี)
- category: เลือกค่าที่ใกล้ที่สุดจากรายการที่กำหนด
- eligibility_levels: high_school = มัธยม, university = มหาวิทยาลัย ถ้าไม่ระบุให้ใส่ทั้งสอง
- official_url: ลิงก์เว็บไซต์ทางการของผู้จัดหรือหน้ารับสมัคร ถ้าหน้านี้คือหน้าทางการให้ใช้ INPUT.url
- analysis: ${ANALYSIS_INSTRUCTION.replace(/INPUT\.competition/g, "ข้อมูลที่อ่านได้").replace(/INPUT\.catalog/g, "INPUT.catalog")}`;

export type ExtractedCompetition = {
  is_competition: boolean;
  fields: {
    title: string; organizer: string; category: string; description: string | null; deadline: string | null; starts_on: string | null;
    eligibility_levels: ("high_school" | "university")[]; min_year: number | null; max_year: number | null; eligibility_note: string | null;
    format: "individual" | "team" | "either"; team_size_min: number | null; team_size_max: number | null;
    location_type: "online" | "onsite" | "hybrid"; location: string | null; official_url: string; poster_url: string | null;
  };
  suggestions: CleanSuggestions;
};

const isoDate = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null);
const nz = (n: number) => (n > 0 ? n : null);
const ns = (s: string) => (s.trim() ? s.trim() : null);

export async function extractCompetition(userId: string, page: { url: string; title: string; text: string; image: string | null; files?: { mimeType: string; data: string }[]; source?: "web" | "file" | "text" }, domains: Domain[], categories: string[] = COMP_CATEGORIES, opts: { db?: AiDb; rateLimit?: number } = {}):
  Promise<{ ok: true; data: ExtractedCompetition; model: string } | { ok: false; reason: AiFailure }> {
  const doc = page.source && page.source !== "web";
  const res = await generateStructured({
    userId, feature: doc ? "competition_import_doc" : "competition_import", schema: extractionSchemaFor(categories), instruction: docPreamble(page.source ?? "web") + EXTRACT_INSTRUCTION, ...opts,
    ...(doc ? { files: page.files, featureLimit: DOC_IMPORT_LIMITS.perHour, timeoutMs: 90_000, maxOutputTokens: 4096 } : {}),
    input: { url: page.url, page_title: page.title, page: page.text, today: new Date().toISOString().slice(0, 10), catalog: catalogInput(domains) },
  });
  if (!res.ok) return res;
  const d = res.data;
  let official = page.url;
  try { const u = new URL(d.official_url); if (/^https?:$/.test(u.protocol)) official = u.href; } catch { /* keep page url */ }
  return {
    ok: true, model: res.model,
    data: {
      is_competition: d.is_competition,
      fields: {
        title: d.title.trim() || page.title, organizer: d.organizer.trim(), category: d.category, description: ns(d.description),
        deadline: isoDate(d.deadline), starts_on: isoDate(d.starts_on),
        eligibility_levels: d.eligibility_levels.length ? d.eligibility_levels : ["high_school", "university"],
        min_year: nz(d.min_year), max_year: nz(d.max_year), eligibility_note: ns(d.eligibility_note), format: d.format,
        team_size_min: nz(d.team_size_min), team_size_max: nz(d.team_size_max), location_type: d.location_type, location: ns(d.location),
        official_url: official, poster_url: page.image,
      },
      suggestions: cleanAnalysis(d.analysis, domains),
    },
  };
}

/* ---------------------------------------------------------------------------
   Discovery: search the web for open competitions (Google Search grounding).
   ------------------------------------------------------------------------- */

const candidatesSchema = z.object({
  candidates: z.array(z.object({ title: z.string().min(2).max(200), organizer: z.string().max(200), url: z.string().max(500) })).max(8),
});

export async function searchCompetitions(userId: string, query: string, level: "high_school" | "university" | "any", max = 5, opts: { db?: AiDb; rateLimit?: number } = {}) {
  const who = level === "high_school" ? "นักเรียนมัธยมศึกษา" : level === "university" ? "นักศึกษามหาวิทยาลัย" : "นักเรียนมัธยมและนักศึกษามหาวิทยาลัย";
  const today = new Date().toISOString().slice(0, 10);
  const found = await generateGroundedText({
    userId, feature: "competition_search", ...opts,
    prompt: `ค้นหาการแข่งขันหรือโครงการประกวดที่ยังเปิดรับสมัครอยู่ (ปิดรับสมัครหลัง ${today}) สำหรับ${who}ในประเทศไทย หัวข้อ: ${query}
ให้ไม่เกิน ${max} รายการ เฉพาะรายการที่มีหน้าเว็บทางการหรือหน้ารับสมัครจริง แต่ละรายการบรรทัดละหนึ่งรายการในรูปแบบ:
ชื่อการแข่งขัน | ผู้จัด | URL เต็มของหน้าทางการ
ห้ามแต่งรายการหรือ URL ขึ้นเอง`,
  });
  if (!found.ok) return found;
  const parsed = await generateStructured({
    userId, feature: "competition_search_parse", schema: candidatesSchema, ...opts,
    instruction: "แปลง INPUT.text เป็นรายการ candidates (title, organizer, url) ใช้เฉพาะรายการและ URL ที่อยู่ใน INPUT.text ห้ามเพิ่มเอง ถ้า url ไม่ครบให้ใส่ \"\"",
    input: { text: found.text },
  });
  if (!parsed.ok) return parsed;
  const candidates = parsed.data.candidates.slice(0, max).map((c) => ({ ...c, url: /^https?:\/\//i.test(c.url) ? c.url : "" }));
  return { ok: true as const, candidates, sources: found.sources, model: found.model };
}
