import "server-only";
import data from "./institutions-th.json";
import { UNIVERSITY_PROVINCE } from "./university-provinces";
import { provinceInText } from "@/lib/geo/thailand";

/**
 * Thai schools (secondary level) and universities, for the institution picker.
 * Picking from one list keeps names identical, so teammate search and matching
 * see students from the same institution as the same place.
 */
export type Institution = { name: string; detail: string; kind: "school" | "university" | "added" };

type Row = { name: string; detail: string; kind: "school" | "university"; key: string; alt: string; province: string };

const strip = (s: string) => s.toLowerCase().replace(/^(โรงเรียน|มหาวิทยาลัย|สถาบัน)/, "").replace(/[\s.\-–()]/g, "");

let rows: Row[] | null = null;
function all(): Row[] {
  if (rows) return rows;
  const d = data as unknown as { provinces: string[]; schools: [string, number][]; universities: [string, string, string][] };
  rows = [
    ...d.universities.map(([name, en, abbr]) => ({ name, detail: en, kind: "university" as const, key: strip(name), alt: strip(`${en} ${abbr}`), province: "" })),
    ...d.schools.map(([name, p]) => ({ name, detail: d.provinces[p] ?? "", kind: "school" as const, key: strip(name), alt: strip(d.provinces[p] ?? ""), province: d.provinces[p] ?? "" })),
  ];
  return rows;
}

/** Best matches first: name starts with the query, then contains it, then English name or province. */
export function searchInstitutions(query: string, level: "high_school" | "university" | null, limit = 20): Institution[] {
  const q = strip(query.trim());
  if (q.length < 1) return [];
  const want = level === "university" ? "university" : level === "high_school" ? "school" : null;
  const scored: [number, Row][] = [];
  for (const r of all()) {
    let s = r.key.startsWith(q) ? 0 : r.key.includes(q) ? 1 : r.alt.includes(q) ? 2 : -1;
    if (s < 0) continue;
    if (want && r.kind !== want) s += 3;
    scored.push([s, r]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length);
  return scored.slice(0, limit).map(([, r]) => ({ name: r.name, detail: r.detail, kind: r.kind }));
}

/** Every province in the list, for browsing schools without typing. */
export function provinces(): string[] {
  return (data as unknown as { provinces: string[] }).provinces;
}

/** Browse without a query: schools in a province, or all universities. */
export function browseInstitutions(level: "high_school" | "university" | null, province: string | null, limit = 400): Institution[] {
  const rows = all().filter((r) => (province ? r.kind === "school" && r.province === province : level === "university" ? r.kind === "university" : false));
  return rows.slice(0, limit).map((r) => ({ name: r.name, detail: r.detail, kind: r.kind }));
}

/** True when the name is already in the built-in list (spacing and prefixes ignored). */
export function isListedInstitution(name: string) {
  const k = strip(name);
  return all().some((r) => r.key === k);
}

export const INSTITUTION_SOURCE = (data as { source: string }).source;

let provinceByKey: Map<string, string | null> | null = null;
/**
 * Province of an institution: from the school list, the university campus map,
 * or a province named in a name a student typed. Null when it cannot be told.
 */
export function provinceOfInstitution(name: string | null | undefined): string | null {
  if (!name) return null;
  if (!provinceByKey) {
    provinceByKey = new Map();
    for (const r of all()) {
      const p = r.kind === "school" ? r.province : UNIVERSITY_PROVINCE[r.name];
      if (!p) continue;
      const seen = provinceByKey.get(r.key);
      // The same school name in two provinces: null marks it ambiguous.
      provinceByKey.set(r.key, seen === undefined || seen === p ? p : null);
    }
  }
  return provinceByKey.get(strip(name)) || provinceInText(name);
}
