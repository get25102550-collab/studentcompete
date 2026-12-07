import { COMP_FORMAT_LABEL, EDU_LABEL, FORMAT_LABEL } from "@/lib/options";
import { thDate } from "@/lib/format";
import { allFree, cleanFeeItems, feeAmountText } from "./fees";
import { cleanSchedule, isDeadlineLabel, scheduleOrLegacy, type ScheduleItem } from "./schedule";
import { cleanTracks } from "./tracks";

/**
 * What goes on a competition's social media post (see src/lib/social-post.tsx).
 * Pure, so it can be tested and shared by the image route and the admin page.
 */
export type SocialPostInput = {
  id: string;
  title: string;
  organizer: string;
  category: string;
  deadline: string | null;
  starts_on: string | null;
  published_at?: string | null;
  created_at?: string | null;
  eligibility_levels: (keyof typeof EDU_LABEL)[];
  format: keyof typeof COMP_FORMAT_LABEL;
  team_size_min: number | null;
  team_size_max: number | null;
  location_type: keyof typeof FORMAT_LABEL;
  location: string | null;
  fee_items?: unknown;
  schedule?: unknown;
  tracks?: unknown;
};

export type SocialOptions = { ribbon?: string | null; highlights?: string[]; title?: string | null };

export const RIBBON_CHOICES = ["auto", "งานแข่งใหม่", "ใกล้ปิดรับสมัคร", "เปิดรับสมัคร", "none"] as const;
export const MAX_HIGHLIGHTS = 4;
const DAY = 86_400_000;
const SHORT_EDU: Partial<Record<keyof typeof EDU_LABEL, string>> = { high_school: "มัธยม", university: "มหาวิทยาลัย" };

/** "งานแข่งใหม่" for 14 days after publishing, "ใกล้ปิดรับสมัคร" in the last 7 days, otherwise "เปิดรับสมัคร"; nothing once closed. */
export function autoRibbon(c: Pick<SocialPostInput, "deadline" | "published_at" | "created_at">, now = new Date()): string | null {
  if (c.deadline) {
    const left = new Date(`${c.deadline}T23:59:59+07:00`).getTime() - now.getTime();
    if (left < 0) return null;
    if (left <= 7 * DAY) return "ใกล้ปิดรับสมัคร";
  }
  const since = c.published_at ?? c.created_at;
  if (since && now.getTime() - new Date(since).getTime() <= 14 * DAY) return "งานแข่งใหม่";
  return "เปิดรับสมัคร";
}

/** "14–15 ก.พ. 2570", "28 ก.พ. – 2 มี.ค. 2570" or one date. */
export function dateRange(date: string, end: string | null) {
  if (!end || end === date) return thDate(date);
  const [y1, m1] = date.split("-"), [y2, m2] = end.split("-");
  if (y1 === y2 && m1 === m2) return `${thDate(date, { day: "numeric" })}–${thDate(end)}`;
  if (y1 === y2) return `${thDate(date, { day: "numeric", month: "short" })} – ${thDate(end)}`;
  return `${thDate(date)} – ${thDate(end)}`;
}

export type ScheduleRow = { label: string; value: string; hot?: boolean; past?: boolean };

/** The admin's schedule (their own headings) as rows; the deadline row is highlighted. Too many rows: keep the first ones and say how many more. */
export function scheduleRows(items: ScheduleItem[], max: number, now = new Date()): ScheduleRow[] {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);
  const rows = items.map((i) => ({ label: i.label, value: dateRange(i.date, i.end_date), hot: isDeadlineLabel(i.label), past: (i.end_date ?? i.date) < today }));
  if (rows.length <= max) return rows;
  return [...rows.slice(0, max - 1), { label: `และอีก ${rows.length - max + 1} รายการ`, value: "ดูบนเว็บ" }];
}

function teamLabel(c: SocialPostInput) {
  if (c.format === "individual" || !c.team_size_max) return COMP_FORMAT_LABEL[c.format];
  const lo = c.team_size_min ?? 1;
  const size = lo >= c.team_size_max ? `${c.team_size_max} คน` : `${lo}–${c.team_size_max} คน`;
  return c.format === "team" ? `ทีมละ ${size}` : `เดี่ยวหรือทีมละ ${size}`;
}

export function feeLabel(feeItems: unknown): string | null {
  const items = cleanFeeItems(feeItems);
  if (!items.length) return null;
  if (allFree(items)) return "ฟรี";
  const priced = items.filter((i) => i.amount !== null && i.amount > 0);
  if (!priced.length) return null;
  const min = Math.min(...priced.map((i) => i.amount as number));
  return priced.length > 1 ? `เริ่มต้น ${feeAmountText(min)}` : feeAmountText(min);
}

/** Highlights when the admin hasn't written any: the categories they entered, then how and where it is run. */
export function defaultHighlights(c: SocialPostInput): string[] {
  const tracks = cleanTracks(c.tracks);
  const place = c.location?.trim() ? `${FORMAT_LABEL[c.location_type]} · ${c.location.trim()}` : FORMAT_LABEL[c.location_type];
  const out: string[] = [];
  if (tracks.length) out.push(`${tracks.length} ประเภท: ${tracks.map((t) => t.name).join(", ")}`);
  out.push(place);
  out.push("หาเพื่อนร่วมทีมได้บน StudentCompete");
  return out;
}

export function cleanHighlights(raw: string | string[] | null | undefined): string[] {
  const list = Array.isArray(raw) ? raw : (raw ?? "").split(/\r?\n/);
  return list.map((h) => h.replace(/\s+/g, " ").trim().slice(0, 80)).filter(Boolean).slice(0, MAX_HIGHLIGHTS);
}

export function socialPostUrl(siteUrl: string, id: string) {
  return `${siteUrl.replace(/\/$/, "")}/explore/${id}?utm_source=social&utm_medium=post`;
}

export function buildSocialPost(c: SocialPostInput, siteUrl: string, opts: SocialOptions = {}, now = new Date()) {
  // The competition's own schedule; else each category's schedule ("ม.ต้น · ปิดรับสมัคร"); else the old deadline / start columns.
  const own = cleanSchedule(c.schedule);
  const fromTracks = cleanTracks(c.tracks).flatMap((t) => t.schedule.map((i) => ({ ...i, label: `${t.name} · ${i.label}` })));
  const schedule = own.length ? own : fromTracks.length ? fromTracks : scheduleOrLegacy(null, c.deadline, c.starts_on);
  const facts: { icon: "users" | "wallet"; label: string; value: string }[] = [];
  const elig = c.eligibility_levels.map((e) => SHORT_EDU[e] ?? EDU_LABEL[e]).join(", ");
  facts.push({ icon: "users", label: "ผู้สมัคร", value: [elig, teamLabel(c)].filter(Boolean).join(" · ") });
  const fee = feeLabel(c.fee_items);
  if (fee) facts.push({ icon: "wallet", label: "ค่าสมัคร", value: fee });

  const ribbonOpt = opts.ribbon ?? "auto";
  const ribbon = ribbonOpt === "auto" ? autoRibbon(c, now) : ribbonOpt === "none" ? null : ribbonOpt.slice(0, 24);
  const custom = opts.highlights?.length ? cleanHighlights(opts.highlights) : [];
  return {
    title: opts.title?.trim() || c.title,
    kicker: `การแข่งขัน · ${c.category}`,
    organizer: c.organizer,
    ribbon,
    schedule,
    facts,
    highlights: custom.length ? custom : defaultHighlights(c),
    highlightsTitle: custom.length ? "ไฮไลต์" : "รายละเอียด",
    url: socialPostUrl(siteUrl, c.id),
  };
}

/** Ready-to-paste caption for the same post. */
export function socialCaption(p: Pick<ReturnType<typeof buildSocialPost>, "title" | "organizer" | "ribbon" | "schedule" | "facts" | "highlights" | "url">, hashtags: string[] = ["StudentCompete", "การแข่งขัน", "หาทีม"]) {
  const lines = [
    `${p.ribbon ? `[${p.ribbon}] ` : ""}${p.title}`,
    p.organizer ? `จัดโดย ${p.organizer}` : "",
    "",
    ...(p.schedule.length ? ["📅 กำหนดการ", ...p.schedule.map((i) => `• ${i.label}: ${dateRange(i.date, i.end_date)}`), ""] : []),
    ...p.facts.map((f) => `${f.label}: ${f.value}`),
    ...(p.highlights.length ? ["", ...p.highlights.map((h) => `✅ ${h}`)] : []),
    "",
    `ดูรายละเอียดและหาเพื่อนร่วมทีมได้ที่ ${p.url.replace(/\?.*$/, "")} หรือสแกน QR ในรูปได้เลย`,
    "",
    hashtags.map((t) => `#${t.replace(/^#/, "").replace(/\s+/g, "")}`).join(" "),
  ];
  return lines.filter((l, i, a) => l !== "" || (i > 0 && a[i - 1] !== "")).join("\n");
}
