import "server-only";
import { z } from "zod";
import { generateStructured, type AiFailure } from "./gemini";
import { CAMP_CATEGORIES } from "@/lib/options";
import { docPreamble } from "@/lib/admin-doc-import";
import { DOC_IMPORT_LIMITS } from "@/lib/doc-import-limits";

/* ---------------------------------------------------------------------------
   Read an academic-camp announcement page and fill in the camp form.
   The result is saved as an unpublished draft that an admin checks first.
   ------------------------------------------------------------------------- */

const campExtractionSchema = z.object({
  is_camp: z.boolean(),
  title: z.string().max(200),
  organizer: z.string().max(200),
  category: z.enum(CAMP_CATEGORIES as [string, ...string[]]),
  description: z.string().max(2000),
  deadline: z.string().max(10),
  starts_on: z.string().max(10),
  ends_on: z.string().max(10),
  eligibility_levels: z.array(z.enum(["high_school", "university"])).max(2),
  min_year: z.number().int().min(0).max(8),
  max_year: z.number().int().min(0).max(8),
  eligibility_note: z.string().max(500),
  fee: z.number().int().min(-1).max(1_000_000),
  seats: z.number().int().min(0).max(100_000),
  location_type: z.enum(["online", "onsite", "hybrid"]),
  location: z.string().max(200),
  official_url: z.string().max(500),
});

const INSTRUCTION = `INPUT.page คือข้อความจากหน้าเว็บ (INPUT.url) อ่านแล้วกรอกข้อมูลค่ายวิชาการตามโครงสร้างที่กำหนด
- is_camp: false ถ้าหน้านี้ไม่ใช่ประกาศรับสมัครค่ายวิชาการ/ค่ายเรียนรู้สำหรับนักเรียนหรือนักศึกษา
- ใช้เฉพาะข้อมูลที่หน้าเว็บระบุไว้ ถ้าไม่มีให้ใส่ "" (ข้อความ) หรือ 0 (ตัวเลข) ห้ามเดา
- วันที่เป็นรูปแบบ YYYY-MM-DD (แปลงปี พ.ศ. เป็น ค.ศ. โดยลบ 543) deadline = วันปิดรับสมัคร starts_on = วันแรกของค่าย ends_on = วันสุดท้ายของค่าย
- fee: ค่าสมัครหรือค่าใช้จ่ายเป็นบาท ถ้าระบุว่าฟรีหรือไม่มีค่าใช้จ่ายให้ใส่ 0 ถ้าไม่ระบุให้ใส่ -1
- seats: จำนวนที่รับ ถ้าไม่ระบุให้ใส่ 0
- description: สรุปเป็นภาษาไทย 3–6 ประโยค รวมหัวข้อ กิจกรรมในค่าย และสิ่งที่ผู้เข้าร่วมจะได้รับ (ถ้ามี)
- category: เลือกค่าที่ใกล้ที่สุดจากรายการที่กำหนด
- eligibility_levels: high_school = มัธยม, university = มหาวิทยาลัย ถ้าไม่ระบุให้ใส่ทั้งสอง
- location: สถานที่จัดค่าย เช่น ชื่อมหาวิทยาลัยและจังหวัด
- official_url: ลิงก์เว็บไซต์ทางการของผู้จัดหรือหน้ารับสมัคร ถ้าหน้านี้คือหน้าทางการให้ใช้ INPUT.url`;

export type ExtractedCamp = {
  title: string; organizer: string; category: string; description: string | null; deadline: string | null; starts_on: string | null; ends_on: string | null;
  eligibility_levels: ("high_school" | "university")[]; min_year: number | null; max_year: number | null; eligibility_note: string | null;
  fee: number | null; seats: number | null; location_type: "online" | "onsite" | "hybrid"; location: string | null; official_url: string; poster_url: string | null;
};

const isoDate = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null);
const nz = (n: number) => (n > 0 ? n : null);
const ns = (s: string) => (s.trim() ? s.trim() : null);

export async function extractCamp(userId: string, page: { url: string; title: string; text: string; image: string | null; files?: { mimeType: string; data: string }[]; source?: "web" | "file" | "text" }):
  Promise<{ ok: true; isCamp: boolean; data: ExtractedCamp } | { ok: false; reason: AiFailure }> {
  const doc = page.source && page.source !== "web";
  const res = await generateStructured({
    userId, feature: doc ? "camp_import_doc" : "camp_import", schema: campExtractionSchema, instruction: docPreamble(page.source ?? "web") + INSTRUCTION, language: "th",
    ...(doc ? { files: page.files, featureLimit: DOC_IMPORT_LIMITS.perHour, timeoutMs: 90_000, maxOutputTokens: 4096 } : {}),
    input: { url: page.url, page_title: page.title, page: page.text, today: new Date().toISOString().slice(0, 10) },
  });
  if (!res.ok) return res;
  const d = res.data;
  let official = page.url;
  try { const u = new URL(d.official_url); if (/^https?:$/.test(u.protocol)) official = u.href; } catch { /* keep page url */ }
  const minY = nz(d.min_year), maxY = nz(d.max_year);
  const start = isoDate(d.starts_on), end = isoDate(d.ends_on);
  return {
    ok: true, isCamp: d.is_camp,
    data: {
      title: (d.title.trim() || page.title).slice(0, 200), organizer: d.organizer.trim(), category: d.category, description: ns(d.description),
      deadline: isoDate(d.deadline), starts_on: start, ends_on: start && end && end < start ? null : end,
      eligibility_levels: d.eligibility_levels.length ? d.eligibility_levels : ["high_school", "university"],
      min_year: minY, max_year: minY && maxY && maxY < minY ? null : maxY, eligibility_note: ns(d.eligibility_note),
      fee: d.fee >= 0 ? d.fee : null, seats: nz(d.seats), location_type: d.location_type, location: ns(d.location),
      official_url: official, poster_url: page.image?.startsWith("https://") ? page.image : null,
    },
  };
}
