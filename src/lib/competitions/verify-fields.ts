/**
 * Checking a competition's stored data against its sources ("ตรวจข้อมูลกับโปสเตอร์").
 * The poster (and gallery images) is read first, because most posters carry the
 * dates, eligibility and fees. Fields the poster does not show are then looked up
 * on the attached links in order: the official website, then each extra link.
 *
 * This file is pure (no server code) so it can be unit tested.
 */
import { COMP_FORMAT_LABEL, EDU_LABEL, FORMAT_LABEL } from "@/lib/options";
import { cleanExtraLinks } from "./extra-links";
import { cleanFeeItems, feeAmountText } from "./fees";
import { cleanTracks, trackText } from "./tracks";

/** Bump when the checks change, so every competition is checked again with the new rules. */
export const VERIFY_VERSION = 2;

export const VERIFY_FIELDS = [
  { key: "title", label: "ชื่อการแข่งขัน" },
  { key: "organizer", label: "ผู้จัด" },
  { key: "deadline", label: "วันปิดรับสมัคร" },
  { key: "starts_on", label: "วันเริ่มแข่ง" },
  { key: "eligibility", label: "คุณสมบัติผู้สมัคร" },
  { key: "team", label: "รูปแบบและจำนวนคนต่อทีม" },
  { key: "location", label: "สถานที่จัด" },
  { key: "fees", label: "ค่าสมัคร" },
  { key: "tracks", label: "ประเภทหรือหัวข้อการแข่งขันและกำหนดการ" },
  { key: "links", label: "ลิงก์สมัคร / เว็บไซต์" },
] as const;
export type VerifyFieldKey = (typeof VERIFY_FIELDS)[number]["key"];
export const FIELD_LABEL = Object.fromEntries(VERIFY_FIELDS.map((f) => [f.key, f.label])) as Record<VerifyFieldKey, string>;
/** Only the poster can show these; a web page is the link itself. */
export const POSTER_ONLY_FIELDS: VerifyFieldKey[] = ["links"];

/** The competition columns this check reads (select("*") so missing optional columns do not break it). */
export type VerifyCompetition = {
  id: string; title: string; organizer: string | null; deadline: string | null; starts_on: string | null;
  eligibility_levels: string[] | null; min_year: number | null; max_year: number | null; eligibility_note: string | null;
  format: string | null; team_size_min: number | null; team_size_max: number | null;
  location_type: string | null; location: string | null; official_url: string | null; poster_url: string | null;
  gallery_urls?: unknown; extra_links?: unknown; fee_items?: unknown; tracks?: unknown; schedule?: unknown; is_sample?: boolean | null; is_published?: boolean | null;
};

export type FieldStatus = "match" | "mismatch" | "missing" | "not_found" | "filled" | "fixed";
export type SourceKind = "poster" | "gallery" | "official_url" | "extra_link";
export type FieldResult = {
  key: VerifyFieldKey; stored: string; status: FieldStatus; found: string; note: string;
  source: SourceKind | null; source_url: string | null;
};
export type SourceLog = { kind: SourceKind; url: string; label: string; ok: boolean; error?: string; fields_checked: number };
export type OverallStatus = "ok" | "mismatch" | "missing" | "unverified" | "error";
export type VerifyResult = {
  id: string; title: string; checked_at: string; data_hash: string; status: OverallStatus;
  fields: FieldResult[]; sources: SourceLog[]; model: string | null; error?: string;
  /** Rules version the check ran with (missing on results from before version 2). */
  version?: number;
  /** Tracks the AI wrote into the competition because none were stored. */
  tracks_filled?: { count: number; source: SourceKind; source_url: string } | { error: string };
};

export const EMPTY = "(ไม่ได้กรอก)";
const yr = (level: string, y: number) => (level === "high_school" ? `ม.${y}` : `ปี ${y}`);

/** The stored values as short Thai text, for the AI to compare and for admins to read. */
export function storedValues(c: VerifyCompetition): Record<VerifyFieldKey, string> {
  const levels = (c.eligibility_levels ?? []).filter((l) => l in EDU_LABEL);
  const years = c.min_year || c.max_year
    ? `ชั้นปี ${c.min_year ? yr(levels.length === 1 ? levels[0] : "university", c.min_year) : "?"}–${c.max_year ? yr(levels.length === 1 ? levels[0] : "university", c.max_year) : "?"}`
    : "";
  const eligibility = [
    levels.map((l) => EDU_LABEL[l as keyof typeof EDU_LABEL]).join(", "), years, c.eligibility_note?.trim() ?? "",
  ].filter(Boolean).join(" · ");
  const format = c.format && c.format in COMP_FORMAT_LABEL ? COMP_FORMAT_LABEL[c.format as keyof typeof COMP_FORMAT_LABEL] : "";
  const size = c.team_size_min || c.team_size_max
    ? `${c.team_size_min ?? "?"}${c.team_size_max && c.team_size_max !== c.team_size_min ? `–${c.team_size_max}` : ""} คน`
    : "";
  const where = c.location_type && c.location_type in FORMAT_LABEL ? FORMAT_LABEL[c.location_type as keyof typeof FORMAT_LABEL] : "";
  const fees = cleanFeeItems(c.fee_items).map((f) => [f.label, feeAmountText(f.amount), f.note].filter(Boolean).join(" ")).join("; ");
  const tracks = cleanTracks(c.tracks).map(trackText).join("; ");
  const links = [c.official_url?.trim(), ...cleanExtraLinks(c.extra_links).map((l) => l.url)].filter(Boolean).join(" , ");
  const or = (s: string) => s.trim() || EMPTY;
  return {
    title: or(c.title ?? ""),
    organizer: or(c.organizer ?? ""),
    deadline: or(c.deadline ?? ""),
    starts_on: or(c.starts_on ?? ""),
    eligibility: or(eligibility),
    team: or([format, size].filter(Boolean).join(" · ")),
    location: or([where, c.location?.trim() ?? ""].filter(Boolean).join(" · ")),
    fees: or(fees),
    tracks: or(tracks),
    links: or(links),
  };
}

/** https gallery images in order (column may not exist yet). */
export function galleryOf(c: VerifyCompetition): string[] {
  return Array.isArray(c.gallery_urls) ? (c.gallery_urls as unknown[]).filter((u): u is string => typeof u === "string" && /^https:\/\//i.test(u)) : [];
}

/** Links to read when the poster lacks a field: official website first, then extra links in the admin's order. */
export function linkSources(c: VerifyCompetition): { kind: SourceKind; url: string; label: string }[] {
  const out: { kind: SourceKind; url: string; label: string }[] = [];
  const seen = new Set<string>();
  const add = (kind: SourceKind, url: string, label: string) => {
    const u = url.trim();
    if (!/^https?:\/\//i.test(u) || seen.has(u)) return;
    seen.add(u); out.push({ kind, url: u, label });
  };
  if (c.official_url) add("official_url", c.official_url, "เว็บไซต์ทางการ");
  for (const l of cleanExtraLinks(c.extra_links)) add("extra_link", l.url, l.label || "ลิงก์เพิ่มเติม");
  return out;
}

/** Changes when anything the check depends on changes, so edited competitions are checked again. */
export function verifyInputKey(c: VerifyCompetition) {
  return JSON.stringify([VERIFY_VERSION, storedValues(c), c.poster_url ?? "", galleryOf(c), linkSources(c).map((l) => l.url)]);
}

/** Turns the AI's verdict into a field status: a value the poster has but the database lacks is "missing". */
export function fieldStatus(stored: string, ai: "match" | "mismatch" | "not_found", found: string): FieldStatus {
  if (ai === "not_found") return "not_found";
  if (stored === EMPTY) return found.trim() ? "missing" : "not_found";
  return ai;
}

export function overallStatus(fields: FieldResult[], error?: string): OverallStatus {
  if (error && !fields.some((f) => f.status !== "not_found")) return "error";
  if (fields.some((f) => f.status === "mismatch")) return "mismatch";
  if (fields.some((f) => f.status === "missing")) return "missing";
  if (fields.some((f) => f.status === "match" || f.status === "filled" || f.status === "fixed")) return "ok";
  return "unverified";
}

export const STATUS_TEXT: Record<OverallStatus, string> = {
  ok: "ตรงกับแหล่งข้อมูล",
  mismatch: "มีข้อมูลไม่ตรง",
  missing: "ยังขาดข้อมูลที่แหล่งข้อมูลมี",
  unverified: "ยืนยันไม่ได้",
  error: "ตรวจไม่สำเร็จ",
};
export const FIELD_STATUS_TEXT: Record<FieldStatus, string> = {
  match: "ตรง", mismatch: "ไม่ตรง", missing: "ยังไม่ได้กรอก", not_found: "ไม่พบในแหล่งข้อมูล", filled: "AI กรอกให้แล้ว", fixed: "แก้ตาม AI แล้ว",
};
export const SOURCE_TEXT: Record<SourceKind, string> = {
  poster: "โปสเตอร์", gallery: "รูปเพิ่มเติม", official_url: "เว็บไซต์ทางการ", extra_link: "ลิงก์เพิ่มเติม",
};

/** Problems first, then unverified, then fine; newest check first within a group. */
export function sortResults(a: VerifyResult, b: VerifyResult) {
  const rank: Record<OverallStatus, number> = { mismatch: 0, missing: 1, error: 2, unverified: 3, ok: 4 };
  return rank[a.status] - rank[b.status] || b.checked_at.localeCompare(a.checked_at);
}

/** Fields the "แก้ตาม AI" button can write back (links are left to the admin). */
export const FIXABLE_FIELDS: VerifyFieldKey[] = ["title", "organizer", "deadline", "starts_on", "eligibility", "team", "location", "fees", "tracks"];
export const canFix = (f: FieldResult) => (f.status === "mismatch" || f.status === "missing") && FIXABLE_FIELDS.includes(f.key) && !!f.found.trim();
