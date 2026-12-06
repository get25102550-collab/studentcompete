/**
 * Competition categories / tracks ("ประเภทการแข่งขัน"): one competition can run
 * several contests (e.g. มัธยมต้น / มัธยมปลาย, or Idea / Prototype), each with its
 * own closing date and event dates. Stored in competitions.tracks as a JSON array
 * of { name, deadline, starts_on, ends_on, note } in display order. Dates are
 * ISO (YYYY-MM-DD) or null. Admins fill them in the form; the AI can fill them
 * from the poster and links (lib/competitions/verify.ts) when none are stored.
 */
import { z } from "zod";

export const MAX_TRACKS = 10;

export type TrackItem = { name: string; deadline: string | null; starts_on: string | null; ends_on: string | null; note: string };

const isoDate = (s: unknown): string | null =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) && !Number.isNaN(Date.parse(s.trim())) ? s.trim() : null;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ใส่วันที่ให้ถูกต้อง").nullable();
export const tracksSchema = z
  .array(z.object({
    name: z.string().trim().min(1, "ใส่ชื่อประเภทการแข่งขันทุกรายการ").max(120, "ชื่อประเภทการแข่งขันยาวได้ไม่เกิน 120 ตัวอักษร"),
    deadline: date, starts_on: date, ends_on: date,
    note: z.string().trim().max(300, "รายละเอียดประเภทการแข่งขันยาวได้ไม่เกิน 300 ตัวอักษร"),
  }).refine((t) => !t.starts_on || !t.ends_on || t.ends_on >= t.starts_on, { message: "วันสิ้นสุดต้องไม่ก่อนวันเริ่มแข่ง" }))
  .max(MAX_TRACKS, `เพิ่มประเภทการแข่งขันได้ไม่เกิน ${MAX_TRACKS} รายการ`);

export function tracksFromForm(fd: FormData): TrackItem[] {
  const names = fd.getAll("track_name").map(String);
  const get = (k: string) => fd.getAll(k).map(String);
  const deadlines = get("track_deadline"), starts = get("track_starts_on"), ends = get("track_ends_on"), notes = get("track_note");
  const out: TrackItem[] = [];
  names.forEach((raw, i) => {
    const t = { name: raw.trim(), deadline: (deadlines[i] ?? "").trim(), starts_on: (starts[i] ?? "").trim(), ends_on: (ends[i] ?? "").trim(), note: (notes[i] ?? "").trim() };
    if (!t.name && !t.deadline && !t.starts_on && !t.ends_on && !t.note) return;
    out.push({ ...t, deadline: t.deadline || null, starts_on: t.starts_on || null, ends_on: t.ends_on || null });
  });
  return out;
}

/** Whatever is in the column (or what the AI returned), keep only well-formed items. */
export function cleanTracks(value: unknown): TrackItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => {
      const starts = isoDate(x.starts_on);
      let ends = isoDate(x.ends_on);
      if (starts && ends && ends < starts) ends = null;
      return {
        name: typeof x.name === "string" ? x.name.trim().slice(0, 120) : "",
        deadline: isoDate(x.deadline), starts_on: starts, ends_on: ends,
        note: typeof x.note === "string" ? x.note.trim().slice(0, 300) : "",
      };
    })
    .filter((x) => x.name)
    .slice(0, MAX_TRACKS);
}

/** "15 ม.ค. 2570" style is done by the page; this is the plain text used for AI comparison. */
export function trackText(t: TrackItem) {
  const dates = [
    t.deadline ? `ปิดรับสมัคร ${t.deadline}` : "",
    t.starts_on ? `แข่ง ${t.starts_on}${t.ends_on && t.ends_on !== t.starts_on ? ` ถึง ${t.ends_on}` : ""}` : "",
  ].filter(Boolean).join(", ");
  return [t.name, dates, t.note].filter(Boolean).join(" · ");
}
