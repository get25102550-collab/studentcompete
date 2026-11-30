import { z } from "zod";

/** The five portfolio sections, in the order they appear in the portfolio tabs. */
export const IMPORT_CATEGORIES = ["project", "competition", "achievement", "certificate", "skill_evidence"] as const;
export type ImportCategory = (typeof IMPORT_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<ImportCategory, string> = {
  project: "โครงการ",
  competition: "ประวัติการแข่งขัน",
  achievement: "ความสำเร็จ",
  certificate: "ใบประกาศ",
  skill_evidence: "หลักฐานทักษะ",
};

export const CATEGORY_HINT: Record<ImportCategory, string> = {
  project: "ผลงานที่ไม่ใช่การแข่งขัน เช่น โครงงานวิชาการ งานวิจัย งานอาสา",
  competition: "การแข่งขันทุกประเภท ยกเว้นการสอบแข่งขันที่วัดด้วยข้อสอบอย่างเดียว",
  achievement: "การสอบแข่งขันที่วัดด้วยข้อสอบ เช่น สอบโอลิมปิกวิชาการ สอบชิงทุน",
  certificate: "การเข้าร่วมค่าย อบรม หรือหลักสูตร",
  skill_evidence: "เอกสารหรือหลักฐานที่แสดงว่ามีทักษะนั้นจริง",
};

/** Limits for one analysis. Gemini takes up to ~20 MB of inline data per request. */
export const IMPORT_LIMITS = {
  maxFiles: 5,
  maxFileBytes: 10 * 1024 * 1024,
  maxTotalBytes: 14 * 1024 * 1024,
  types: ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const,
  perHour: 5,
};

const text = (max: number) => z.string().max(max).nullable();

/** What Gemini must return. Every item is a proposal the student reviews before saving. */
export const importResultSchema = z.object({
  items: z.array(z.object({
    category: z.enum(IMPORT_CATEGORIES),
    title: z.string().min(2).max(200),
    description: text(1000),
    role: text(120),
    organizer: text(160),
    team_name: text(120),
    result: text(160),
    start_date: text(10),
    end_date: text(10),
    url: text(500),
    skill_ids: z.array(z.number().int()).max(8),
    source: z.string().max(200),
  })).max(40),
  notes: text(500),
});
export type ImportResult = z.infer<typeof importResultSchema>;

/** One editable proposal on the review screen. */
export type ImportDraft = {
  key: string;
  category: ImportCategory;
  title: string;
  description: string;
  role: string;
  organizer: string;
  team_name: string;
  result: string;
  start_date: string;
  end_date: string;
  url: string;
  skill_ids: number[];
  source: string;
};

const isoDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? fixBuddhistYear(v) : "");
/** Thai documents use the Buddhist calendar (2567 = 2024). Convert if the model forgot to. */
function fixBuddhistYear(v: string) {
  const y = Number(v.slice(0, 4));
  return y > 2400 ? `${y - 543}${v.slice(4)}` : v;
}
const httpUrl = (v: string | null) => (v && /^https?:\/\/[^\s]+$/i.test(v) ? v.slice(0, 500) : "");

/** Turn the model's answer into clean drafts: valid dates and URLs only, and known skill ids only. */
export function toDrafts(result: ImportResult, knownSkillIds: Set<number>): ImportDraft[] {
  return result.items.map((it, i) => ({
    key: `d${i}`,
    category: it.category,
    title: it.title.trim().slice(0, 160),
    description: (it.description ?? "").trim(),
    role: (it.role ?? "").trim(),
    organizer: (it.organizer ?? "").trim(),
    team_name: (it.team_name ?? "").trim(),
    result: (it.result ?? "").trim(),
    start_date: isoDate(it.start_date),
    end_date: isoDate(it.end_date),
    url: httpUrl(it.url),
    skill_ids: [...new Set(it.skill_ids.filter((id) => knownSkillIds.has(id)))].slice(0, 8),
    source: it.source.trim(),
  }));
}
