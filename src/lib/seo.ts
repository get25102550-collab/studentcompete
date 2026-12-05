import { PUBLIC_BASE_URL } from "@/lib/env";

export const SITE_NAME = "StudentCompete";
/** Home page title and description. The root layout's default title uses the same text, so the two never disagree. */
export const HOME_TITLE = "StudentCompete | แพลตฟอร์มพัฒนาทักษะและค้นหาการแข่งขัน";
export const HOME_DESCRIPTION = "แพลตฟอร์มพัฒนาทักษะ ประเมินศักยภาพ วางแผนการเรียนรู้ และค้นหาการแข่งขันสำหรับนักเรียนและนักศึกษา";
export const DEFAULT_OG_IMAGE = { url: "/og-image.jpg", width: 1200, height: 630, alt: "StudentCompete รวมงานแข่งขันสำหรับนักเรียนและนักศึกษา" };

/** Thai Buddhist-era year, e.g. 2569. Search terms like "งานแข่ง 2569" use it. */
export function thaiYear(d = new Date()) {
  return d.getFullYear() + 543;
}

export function absoluteUrl(path: string) {
  return `${PUBLIC_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Plain-text excerpt for meta descriptions: no line breaks, cut on a word boundary. */
export function excerpt(text: string | null | undefined, max = 155) {
  const s = (text ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trim()}…`;
}

/** Serialise structured data for a <script type="application/ld+json"> tag, safe against "</script>" injection. */
export function jsonLdHtml(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
