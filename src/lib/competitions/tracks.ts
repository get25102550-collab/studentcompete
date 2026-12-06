/**
 * Competition categories / topics ("ประเภทหรือหัวข้อการแข่งขัน"): one competition can
 * run several contests (ม.ต้น / ม.ปลาย, Idea / Prototype, several topics...), each
 * with its own schedule whose headings the admin writes. Stored in
 * competitions.tracks as a JSON array of { name, schedule, note } in display order
 * (schedule: see ./schedule). Older items with fixed deadline / starts_on / ends_on
 * fields are read as schedule rows. Admins fill them in the form; the AI can fill
 * them from the poster and links (lib/competitions/verify.ts) when none are stored.
 */
import { z } from "zod";
import { cleanSchedule, scheduleFromJson, scheduleSchema, scheduleText, DEADLINE_LABEL, type ScheduleItem } from "./schedule";

export const MAX_TRACKS = 10;

export type TrackItem = { name: string; schedule: ScheduleItem[]; note: string };

export const tracksSchema = z
  .array(z.object({
    name: z.string().trim().min(1, "ใส่ชื่อประเภทการแข่งขันทุกรายการ").max(120, "ชื่อประเภทการแข่งขันยาวได้ไม่เกิน 120 ตัวอักษร"),
    schedule: scheduleSchema,
    note: z.string().trim().max(300, "รายละเอียดประเภทการแข่งขันยาวได้ไม่เกิน 300 ตัวอักษร"),
  }))
  .max(MAX_TRACKS, `เพิ่มประเภทการแข่งขันได้ไม่เกิน ${MAX_TRACKS} รายการ`);

export function tracksFromForm(fd: FormData): TrackItem[] {
  const names = fd.getAll("track_name").map(String);
  const notes = fd.getAll("track_note").map(String);
  const schedules = fd.getAll("track_schedule");
  const out: TrackItem[] = [];
  names.forEach((raw, i) => {
    const t = { name: raw.trim(), schedule: scheduleFromJson(schedules[i] ?? null), note: (notes[i] ?? "").trim() };
    if (!t.name && !t.schedule.length && !t.note) return;
    out.push(t);
  });
  return out;
}

/** Old (and AI) items carry fixed date fields: turn them into schedule rows. */
function legacySchedule(x: Record<string, unknown>): unknown[] {
  const rows: unknown[] = [];
  if (typeof x.deadline === "string") rows.push({ label: DEADLINE_LABEL, date: x.deadline, end_date: null });
  if (typeof x.starts_on === "string") rows.push({ label: "วันแข่ง", date: x.starts_on, end_date: x.ends_on ?? null });
  return rows;
}

/** Whatever is in the column (or what the AI returned), keep only well-formed items. */
export function cleanTracks(value: unknown): TrackItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({
      name: typeof x.name === "string" ? x.name.trim().slice(0, 120) : "",
      schedule: cleanSchedule(Array.isArray(x.schedule) ? x.schedule : legacySchedule(x)),
      note: typeof x.note === "string" ? x.note.trim().slice(0, 300) : "",
    }))
    .filter((x) => x.name)
    .slice(0, MAX_TRACKS);
}

/** Plain text used for the AI comparison and the admin results table. */
export function trackText(t: TrackItem) {
  return [t.name, scheduleText(t.schedule), t.note].filter(Boolean).join(" · ");
}
