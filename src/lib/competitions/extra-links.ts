/**
 * Extra links on a competition, beyond the official website: a Google Form to
 * register or submit, a Facebook page or group, a LINE OpenChat, a rules PDF on
 * Google Drive, a YouTube briefing and so on. Stored in competitions.extra_links
 * as a JSON array of { label, url, note } in the admin's order: the label is the
 * heading students see ("สมัครแข่งขัน"), the note says what the link is for.
 */
import { z } from "zod";

export const MAX_EXTRA_LINKS = 8;

export type ExtraLink = { label: string; url: string; note: string };

export type LinkKind = "form" | "facebook" | "line" | "youtube" | "drive" | "discord" | "instagram" | "tiktok" | "link";

const HOSTS: [RegExp, LinkKind][] = [
  [/^(docs\.google\.com\/forms|forms\.gle|forms\.office\.com|forms\.microsoft\.com)/, "form"],
  [/^((www|m|web)\.)?(facebook\.com|fb\.com|fb\.me|fb\.watch)/, "facebook"],
  [/^(line\.me|lin\.ee|liff\.line\.me)/, "line"],
  [/^((www|m)\.)?(youtube\.com|youtu\.be)/, "youtube"],
  [/^(drive\.google\.com|docs\.google\.com)/, "drive"],
  [/^((www)\.)?(discord\.gg|discord\.com)/, "discord"],
  [/^((www)\.)?instagram\.com/, "instagram"],
  [/^((www|vm|vt)\.)?tiktok\.com/, "tiktok"],
];

export function linkKind(url: string): LinkKind {
  const bare = url.replace(/^https?:\/\//i, "").toLowerCase();
  return HOSTS.find(([re]) => re.test(bare))?.[1] ?? "link";
}

/** The label shown when the admin left it blank. */
export const DEFAULT_LABEL: Record<LinkKind, string> = {
  form: "แบบฟอร์ม Google Form",
  facebook: "เพจ Facebook",
  line: "LINE OpenChat",
  youtube: "วิดีโอ YouTube",
  drive: "เอกสารเพิ่มเติม",
  discord: "Discord",
  instagram: "Instagram",
  tiktok: "TikTok",
  link: "ลิงก์เพิ่มเติม",
};

export function linkLabel(l: ExtraLink) {
  return l.label.trim() || DEFAULT_LABEL[linkKind(l.url)];
}

export const extraLinksSchema = z
  .array(z.object({
    label: z.string().trim().max(80, "ชื่อลิงก์ยาวได้ไม่เกิน 80 ตัวอักษร"),
    url: z.string().trim().max(1000).regex(/^https?:\/\/[^\s]+\.[^\s]+$/i, "ลิงก์ต้องขึ้นต้นด้วย https://"),
    note: z.string().trim().max(200, "คำอธิบายยาวได้ไม่เกิน 200 ตัวอักษร"),
  }))
  .max(MAX_EXTRA_LINKS, `เพิ่มลิงก์ได้ไม่เกิน ${MAX_EXTRA_LINKS} ลิงก์`);

/** Rows from the admin form: link_label[i] and link_note[i] go with link_url[i]; rows with no URL are dropped. */
export function extraLinksFromForm(fd: FormData): ExtraLink[] {
  const labels = fd.getAll("link_label").map(String);
  const notes = fd.getAll("link_note").map(String);
  const urls = fd.getAll("link_url").map(String);
  const out: ExtraLink[] = [];
  const seen = new Set<string>();
  urls.forEach((raw, i) => {
    let url = raw.trim();
    if (!url) return;
    if (!/^[a-z]+:\/\//i.test(url)) url = `https://${url}`;
    if (seen.has(url)) return;
    seen.add(url);
    out.push({ label: (labels[i] ?? "").trim(), url, note: (notes[i] ?? "").trim() });
  });
  return out;
}

/** Whatever is in the column, keep only well-formed http(s) links. */
export function cleanExtraLinks(value: unknown): ExtraLink[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is ExtraLink => !!x && typeof x === "object" && typeof (x as ExtraLink).url === "string")
    .map((x) => ({ label: typeof x.label === "string" ? x.label : "", url: x.url.trim(), note: typeof x.note === "string" ? x.note : "" }))
    .filter((x) => /^https?:\/\/\S+$/i.test(x.url))
    .slice(0, MAX_EXTRA_LINKS);
}

/**
 * Where the main "apply" button goes: the official website when there is one,
 * otherwise the first form link (a competition may only have a Google Form),
 * otherwise the first extra link. Null when there is no link at all.
 */
export function applyTarget(officialUrl: string | null | undefined, links: ExtraLink[]): { url: string; label: string } | null {
  if (officialUrl) return { url: officialUrl, label: "สมัครที่เว็บไซต์ทางการ" };
  const form = links.find((l) => linkKind(l.url) === "form");
  if (form) return { url: form.url, label: "สมัครผ่านแบบฟอร์ม" };
  const first = links[0];
  return first ? { url: first.url, label: linkLabel(first) } : null;
}
