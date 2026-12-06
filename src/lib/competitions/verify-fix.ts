import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateStructured, hashInput, type AiDb, type AiFailure } from "@/lib/ai/gemini";
import { cleanFeeItems, feeItemsSchema } from "./fees";
import { cleanTracks, tracksSchema } from "./tracks";
import { cleanSchedule, syncSchedule } from "./schedule";
import { canFix, storedValues, verifyInputKey, overallStatus, type VerifyCompetition, type VerifyFieldKey, type VerifyResult } from "./verify-fields";

/*
  "แก้ตาม AI": writes the values the check found on the poster/links back into
  the competition. The AI turns the found text (Thai dates, "ม.4–ม.6", "ทีมละ 3
  คน"...) into column values; only the columns of the chosen fields change.
*/

const fixSchema = z.object({
  title: z.string().max(200), organizer: z.string().max(200),
  deadline: z.string().max(10), starts_on: z.string().max(10),
  eligibility_levels: z.array(z.enum(["high_school", "university"])).max(2),
  min_year: z.number().int().min(0).max(8), max_year: z.number().int().min(0).max(8), eligibility_note: z.string().max(500),
  format: z.enum(["individual", "team", "either", ""]), team_size_min: z.number().int().min(0).max(20), team_size_max: z.number().int().min(0).max(20),
  location_type: z.enum(["online", "onsite", "hybrid", ""]), location: z.string().max(200),
  fee_items: z.array(z.object({ label: z.string().max(80), amount: z.number().int().min(-1).max(1_000_000), note: z.string().max(200) })).max(10),
  tracks: z.array(z.object({ name: z.string().max(120), deadline: z.string().max(10), starts_on: z.string().max(10), ends_on: z.string().max(10), note: z.string().max(300) })).max(10),
});

const INSTRUCTION = `INPUT.fields คือช่องข้อมูลการแข่งขันที่ต้องแก้ แต่ละช่องมี found = ค่าที่อ่านได้จากโปสเตอร์หรือเว็บไซต์ทางการ และ stored = ค่าเดิมในระบบ
แปลงค่า found ของแต่ละช่องเป็นค่าที่บันทึกลงฐานข้อมูลได้ตามโครงสร้าง ใช้เฉพาะข้อมูลใน found (ถ้า found ไม่ครบ ให้ใช้ส่วนที่เหลือจาก INPUT.current)
- title: ชื่อการแข่งขัน · organizer: ผู้จัด
- deadline: วันปิดรับสมัคร · starts_on: วันเริ่มแข่ง รูปแบบ YYYY-MM-DD ค.ศ. (แปลง พ.ศ. โดยลบ 543 ถ้าไม่มีปีให้ใช้ปีที่ใกล้ INPUT.today ที่สุดในอนาคต)
- eligibility: eligibility_levels (high_school = มัธยม, university = มหาวิทยาลัย), min_year/max_year ชั้นปี (ม.4 = 4, ปี 1 = 1, ไม่จำกัด = 0), eligibility_note เงื่อนไขอื่นสั้น ๆ
- team: format (individual = เดี่ยว, team = ทีม, either = ได้ทั้งสองแบบ), team_size_min/team_size_max (0 = ไม่ระบุ)
- location: location_type (online/onsite/hybrid), location สถานที่
- fees: fee_items แต่ละรายการ label หัวข้อ, amount เป็นบาทจำนวนเต็ม (0 = ฟรี, -1 = ไม่มีราคาตายตัว), note
- tracks: ประเภทหรือหัวข้อการแข่งขัน name, deadline, starts_on, ends_on (YYYY-MM-DD หรือ ""), note
ค่าของช่องที่ไม่ได้อยู่ใน INPUT.fields ให้ใส่ "" หรือ 0 หรือ [] ห้ามเดาข้อมูลที่ไม่มี`;

const iso = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null);

export type FixOutcome = { ok: true; fixed: VerifyFieldKey[]; skipped: VerifyFieldKey[]; note: string } | { ok: false; error: string };

export async function fixFromResult(
  db: SupabaseClient, ai: { userId: string; db: AiDb; rateLimit: number }, c: VerifyCompetition, result: VerifyResult, keys: VerifyFieldKey[],
): Promise<FixOutcome & { result?: VerifyResult }> {
  const todo = result.fields.filter((f) => keys.includes(f.key) && canFix(f));
  if (!todo.length) return { ok: false, error: "ไม่มีช่องที่แก้ตาม AI ได้" };
  const res = await generateStructured({
    userId: ai.userId, db: ai.db, rateLimit: ai.rateLimit, feature: "competition_verify_fix", schema: fixSchema, looseSchema: true,
    instruction: INSTRUCTION, thaiStyle: false, temperature: 0, maxOutputTokens: 2048, timeoutMs: 40_000,
    system: "คุณแปลงข้อมูลการแข่งขันเป็นข้อมูลที่มีโครงสร้างอย่างแม่นยำ ใช้เฉพาะข้อมูลที่ได้รับ",
    input: {
      today: new Date().toISOString().slice(0, 10),
      fields: todo.map((f) => ({ field: f.key, stored: f.stored, found: f.found, note: f.note })),
      current: { title: c.title, organizer: c.organizer, deadline: c.deadline, starts_on: c.starts_on, eligibility_levels: c.eligibility_levels, min_year: c.min_year, max_year: c.max_year, eligibility_note: c.eligibility_note, format: c.format, team_size_min: c.team_size_min, team_size_max: c.team_size_max, location_type: c.location_type, location: c.location },
    },
  });
  if (!res.ok) return { ok: false, error: failText(res.reason) };
  const d = res.data;
  const row: Record<string, unknown> = {};
  const fixed: VerifyFieldKey[] = [], skipped: VerifyFieldKey[] = [];
  const done = (k: VerifyFieldKey, ok: boolean) => (ok ? fixed : skipped).push(k);
  const extra: { fee_items?: unknown; tracks?: unknown; schedule?: unknown } = {};
  for (const f of todo) {
    switch (f.key) {
      case "title": if (d.title.trim()) row.title = d.title.trim(); done(f.key, !!d.title.trim()); break;
      case "organizer": if (d.organizer.trim()) row.organizer = d.organizer.trim(); done(f.key, !!d.organizer.trim()); break;
      case "deadline": { const v = iso(d.deadline); if (v) row.deadline = v; done(f.key, !!v); break; }
      case "starts_on": { const v = iso(d.starts_on); if (v) row.starts_on = v; done(f.key, !!v); break; }
      case "eligibility": {
        if (d.eligibility_levels.length) row.eligibility_levels = d.eligibility_levels;
        row.min_year = d.min_year || null; row.max_year = d.max_year || null;
        if (row.min_year && row.max_year && (row.max_year as number) < (row.min_year as number)) [row.min_year, row.max_year] = [row.max_year, row.min_year];
        if (d.eligibility_note.trim()) row.eligibility_note = d.eligibility_note.trim();
        done(f.key, true); break;
      }
      case "team": {
        if (d.format) row.format = d.format;
        row.team_size_min = d.team_size_min || null; row.team_size_max = d.team_size_max || null;
        done(f.key, !!d.format || !!d.team_size_min || !!d.team_size_max); break;
      }
      case "location": {
        if (d.location_type) row.location_type = d.location_type;
        if (d.location.trim()) row.location = d.location.trim();
        done(f.key, !!d.location_type || !!d.location.trim()); break;
      }
      case "fees": {
        const items = cleanFeeItems(d.fee_items.map((x) => ({ ...x, amount: x.amount < 0 ? null : x.amount })));
        const okItems = items.length > 0 && feeItemsSchema.safeParse(items).success;
        if (okItems) extra.fee_items = items;
        done(f.key, okItems); break;
      }
      case "tracks": {
        const items = cleanTracks(d.tracks);
        const okItems = items.length > 0 && tracksSchema.safeParse(items).success;
        if (okItems) extra.tracks = items;
        done(f.key, okItems); break;
      }
      default: done(f.key, false);
    }
  }
  // Keep the schedule (headings the admin wrote) in step with the fixed deadline / start date.
  const sched = cleanSchedule(c.schedule);
  if (sched.length && (row.deadline || row.starts_on)) extra.schedule = syncSchedule(sched, { deadline: row.deadline as string | undefined, starts_on: row.starts_on as string | undefined });
  if (!fixed.length) return { ok: false, error: "AI แปลงค่าที่อ่านได้เป็นข้อมูลที่บันทึกได้ไม่สำเร็จ ลองแก้เองในหน้าแก้ไข" };
  if (Object.keys(row).length) {
    const { error } = await db.from("competitions").update(row).eq("id", c.id);
    if (error) { console.error("[verify fix]", error.message); return { ok: false, error: "บันทึกไม่สำเร็จ กรุณาลองใหม่" }; }
  }
  let note = "";
  for (const [col, value] of Object.entries(extra)) {
    const { error } = await db.from("competitions").update({ [col]: value }).eq("id", c.id);
    if (error && col === "schedule") { note += " (ปรับกำหนดการไม่สำเร็จ ตรวจในหน้าแก้ไขอีกครั้ง)"; continue; }
    if (error) {
      const k: VerifyFieldKey = col === "tracks" ? "tracks" : "fees";
      fixed.splice(fixed.indexOf(k), 1); skipped.push(k);
      note += col === "tracks" ? " (ยังบันทึกประเภทการแข่งขันไม่ได้ ต้องรัน migration 0039 ก่อน)" : " (บันทึกค่าสมัครไม่สำเร็จ)";
    }
  }
  // Refresh the stored values and mark the written fields, so the nightly check does not redo this one.
  const { data: fresh } = await db.from("competitions").select("*").eq("id", c.id).maybeSingle();
  const now = (fresh ?? c) as VerifyCompetition;
  const sv = storedValues(now);
  const fields = result.fields.map((f) => (fixed.includes(f.key) ? { ...f, stored: sv[f.key], status: "fixed" as const, note: "" } : { ...f, stored: sv[f.key] }));
  const updated: VerifyResult = { ...result, title: now.title, fields, status: overallStatus(fields, result.error), data_hash: hashInput(verifyInputKey(now)) };
  return { ok: true, fixed, skipped, note, result: updated };
}

function failText(r: AiFailure) {
  return r === "rate_limited" ? "ใช้ AI ครบโควตาแล้ว ลองใหม่ภายหลัง" : r === "not_configured" ? "ยังไม่ได้ตั้งค่า AI" : "AI ตอบไม่สำเร็จ กรุณาลองใหม่";
}
