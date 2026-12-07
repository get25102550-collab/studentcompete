/**
 * Schedule of a competition or of one of its categories ("กำหนดการ"): dated items
 * whose heading the admin writes ("ปิดรับสมัคร", "ส่งผลงานรอบแรก", "ประกาศผล"...).
 * Stored as a JSON array of { label, date, end_date } in display order (ISO dates).
 * The competition's deadline / starts_on columns are derived from it, so sorting,
 * "closing soon" and reminder emails keep working.
 */
import { z } from "zod";

export const MAX_SCHEDULE = 12;
export type ScheduleItem = { label: string; date: string; end_date: string | null };

export const SCHEDULE_LABEL_IDEAS = ["ปิดรับสมัคร", "วันเริ่มแข่ง", "ส่งผลงานรอบแรก", "ประกาศผลรอบคัดเลือก", "รอบชิงชนะเลิศ", "ประกาศผล", "ปฐมนิเทศ", "วันแข่งขัน"];
export const DEADLINE_LABEL = "ปิดรับสมัคร";
export const START_LABEL = "วันเริ่มแข่ง";

const isIso = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
// "เปิดรับสมัคร" (applications open) contains "ปิดรับ" too: not a deadline.
const DEADLINE_RE = /(?<!เ)ปิดรับ|หมดเขต|รับสมัครถึง|สมัครภายใน|deadline|closing/i;
const START_RE = /แข่ง|เริ่ม|start|competition day|event/i;

export const scheduleSchema = z
  .array(z.object({
    label: z.string().trim().min(1, "ใส่หัวข้อกำหนดการทุกรายการ").max(80, "หัวข้อกำหนดการยาวได้ไม่เกิน 80 ตัวอักษร"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ใส่วันที่ของกำหนดการทุกรายการ"),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  }).refine((s) => !s.end_date || s.end_date >= s.date, { message: "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม" }))
  .max(MAX_SCHEDULE, `เพิ่มกำหนดการได้ไม่เกิน ${MAX_SCHEDULE} รายการ`);

/** Keep only well-formed items (column value, form JSON or AI output). */
export function cleanSchedule(value: unknown): ScheduleItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => {
      const date = isIso(x.date) ? x.date : "";
      const end = isIso(x.end_date) && date && x.end_date > date ? x.end_date : null;
      return { label: typeof x.label === "string" ? x.label.trim().slice(0, 80) : "", date, end_date: end };
    })
    .filter((x) => x.label && x.date)
    .slice(0, MAX_SCHEDULE);
}

/** The form posts each schedule as JSON in one hidden field. Rows without a date (e.g. an untouched "ปิดรับสมัคร" row) are dropped. */
export function scheduleFromJson(raw: FormDataEntryValue | null): ScheduleItem[] {
  try {
    const v = JSON.parse(String(raw ?? "[]"));
    if (!Array.isArray(v)) return [];
    return v
      .filter((x) => x && typeof x === "object")
      .map((x) => ({ label: String(x.label ?? "").trim(), date: String(x.date ?? "").trim(), end_date: String(x.end_date ?? "").trim() || null }))
      .filter((x) => x.date);
  } catch {
    return [];
  }
}

export const isDeadlineLabel = (label: string) => DEADLINE_RE.test(label);
export const isStartLabel = (label: string) => !DEADLINE_RE.test(label) && START_RE.test(label);

/** deadline = first "ปิดรับสมัคร"-like item; starts_on = first "แข่ง/เริ่ม"-like item. */
export function deriveDates(items: ScheduleItem[]): { deadline: string | null; starts_on: string | null } {
  return {
    deadline: items.find((i) => isDeadlineLabel(i.label))?.date ?? null,
    starts_on: items.find((i) => isStartLabel(i.label))?.date ?? null,
  };
}

/** What the form starts with: the stored schedule, or rows made from the old deadline/start columns. */
export function scheduleOrLegacy(stored: unknown, deadline: string | null | undefined, startsOn: string | null | undefined): ScheduleItem[] {
  const items = cleanSchedule(stored);
  if (items.length) return items;
  return [
    ...(deadline ? [{ label: DEADLINE_LABEL, date: deadline, end_date: null }] : []),
    ...(startsOn ? [{ label: START_LABEL, date: startsOn, end_date: null }] : []),
  ];
}

/** After deadline/starts_on change elsewhere (AI fix), move the matching schedule items too. */
export function syncSchedule(items: ScheduleItem[], dates: { deadline?: string | null; starts_on?: string | null }): ScheduleItem[] {
  let out = items.map((i) => ({ ...i }));
  const put = (date: string, match: (l: string) => boolean, label: string) => {
    const i = out.findIndex((x) => match(x.label));
    if (i >= 0) out[i] = { ...out[i], date, end_date: out[i].end_date && out[i].end_date! > date ? out[i].end_date : null };
    else out = [...out, { label, date, end_date: null }];
  };
  if (dates.deadline) put(dates.deadline, isDeadlineLabel, DEADLINE_LABEL);
  if (dates.starts_on) put(dates.starts_on, isStartLabel, START_LABEL);
  return out.slice(0, MAX_SCHEDULE);
}

export function scheduleText(items: ScheduleItem[]) {
  return items.map((i) => `${i.label} ${i.date}${i.end_date ? ` ถึง ${i.end_date}` : ""}`).join(", ");
}
