import { EN_EXACT, EN_PATTERNS } from "./en";

/**
 * Thai → English for UI text. Thai source text is the key, so text from any
 * component, server action message or validation error translates the same way.
 * Unknown text (user content, competition descriptions) is left unchanged.
 */
const TH = /[฀-๿]/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A quoted hole (“{}” or "{}") holds a name — user or catalog content — that may stay as written.
// So does {*}: a hole for data such as a competition title, organizer or venue.
// {y} is a Buddhist-era year (2569), written in English as the common-era year (2026).
const HOLE = /\{[*y]?\}/g;
const COMPILED = EN_PATTERNS.map(([th, en]) => {
  const seg = th.split(HOLE);
  const kind = [...th.matchAll(HOLE)].map((m) => m[0]);
  const quoted = seg.slice(0, -1).map((a, i) => kind[i] === "{*}" || (/[“"]$/.test(a) && /^[”"]/.test(seg[i + 1])));
  const re = new RegExp("^" + seg.map(esc).reduce((acc, part, i) => acc + (kind[i - 1] === "{y}" ? "(\\d{4})" : "(.+?)") + part) + "$");
  return { re, en, quoted, year: kind.map((k) => k === "{y}") };
});
const extra = new Map<string, string>();

/** Add runtime entries, e.g. skills added by admins (name_th → name_en). */
export function addTranslations(pairs: Record<string, string>) {
  for (const [k, v] of Object.entries(pairs)) if (k && v) extra.set(norm(k), v);
}

const MONTHS: Record<string, string> = {
  "ม.ค.": "Jan", "ก.พ.": "Feb", "มี.ค.": "Mar", "เม.ย.": "Apr", "พ.ค.": "May", "มิ.ย.": "Jun",
  "ก.ค.": "Jul", "ส.ค.": "Aug", "ก.ย.": "Sep", "ต.ค.": "Oct", "พ.ย.": "Nov", "ธ.ค.": "Dec",
  "มกราคม": "January", "กุมภาพันธ์": "February", "มีนาคม": "March", "เมษายน": "April", "พฤษภาคม": "May", "มิถุนายน": "June",
  "กรกฎาคม": "July", "สิงหาคม": "August", "กันยายน": "September", "ตุลาคม": "October", "พฤศจิกายน": "November", "ธันวาคม": "December",
};
const MONTH_RE = new RegExp(`(\\d{1,2}) (${Object.keys(MONTHS).map(esc).join("|")})(?: (\\d{4}))?`, "g");
/** "15 ม.ค. 2570" → "15 Jan 2027" (Buddhist era → Common era). */
function dates(s: string) {
  return s.replace(MONTH_RE, (_, d, m, y) => `${d} ${MONTHS[m]}${y ? " " + (Number(y) - 543) : ""}`);
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

function one(s: string, depth = 0): string | null {
  const hit = EN_EXACT[s] ?? extra.get(s);
  if (hit != null) return hit;
  for (const p of COMPILED) {
    const m = s.match(p.re);
    if (m) {
      // Captured parts must translate too (or contain no Thai): a half-translated
      // sentence reads worse than the original, so fall through instead.
      const parts = m.slice(1).map((v, k) => (TH.test(v) ? (depth < 4 ? one(norm(v), depth + 1) : null) ?? (p.quoted[k] ? v : null) : v));
      if (parts.some((v) => v == null)) continue;
      let i = 0;
      return p.en.replace(/\{\}/g, () => { const k = i++; const v = parts[k] ?? ""; return p.year[k] ? String(Number(v) - 543) : v; });
    }
  }
  if (depth < 4) {
    // Lists joined in code: "A · B", "A, B", "A / B"
    for (const sep of [" · ", ". ", ", ", " / ", " | ", " — ", ": "]) {
      if (!s.includes(sep)) continue;
      const parts = s.split(sep);
      let changed = false;
      const out = parts.map((p) => { const t = TH.test(p) ? one(norm(p), depth + 1) : null; if (t != null) changed = true; return t ?? p; });
      if (changed) return out.join(sep);
    }
  }
  return null;
}

/** Translate a piece of text; keeps surrounding whitespace. Returns null if nothing changed. */
export function toEnglish(text: string): string | null {
  if (!text || !TH.test(text)) return null;
  const lead = text.match(/^\s*/)![0], trail = text.match(/\s*$/)![0];
  const core = dates(norm(text));
  if (!TH.test(core)) return lead + core + trail;
  const t = one(core);
  if (t != null) return lead + t + trail;
  return core !== norm(text) ? lead + core + trail : null;
}

/** For code that needs a translated string directly (server or client). */
export function tr(text: string, locale: "th" | "en") {
  return locale === "en" ? toEnglish(text) ?? text : text;
}
