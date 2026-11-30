import "server-only";
import { AI_FAILURE_TEXT, type AiDb } from "@/lib/ai/gemini";
import { extractCompetition, searchCompetitions } from "@/lib/ai/competitions";
import { fetchPage } from "@/lib/fetch-page";
import { getCatalog } from "@/lib/data/skills";
import { getOptionLists } from "@/lib/catalog/options";
import { friendlyDbError } from "@/lib/action";

/*
  Shared by the admin buttons ("ค้นหาการแข่งขันใหม่บนเว็บ", "นำเข้าจาก URL") and the
  daily scheduled job. Everything found here is saved as a *pending* import; nothing
  reaches students until an admin approves it in /admin/import.
*/

type AiOpts = { rateLimit?: number; aiDb?: AiDb };

/** Read one page with AI and save it as a pending import (or a failed one, with the reason). */
export async function importCompetitionPage(db: AiDb, userId: string | null, url: string, kind: "url" | "search", query: string | null,
  ai: AiOpts & { aiUserId: string; isKnown?: (url: string, title: string) => boolean }) {
  const page = await fetchPage(url);
  if (!page.ok) {
    await db.from("competition_imports").insert({ source_url: url, source_kind: kind, query, status: "failed", error: page.error, created_by: userId });
    return { ok: false as const, error: page.error };
  }
  const { domains } = await getCatalog();
  const res = await extractCompetition(ai.aiUserId, page, domains, (await getOptionLists()).compCategories, { db: ai.aiDb, rateLimit: ai.rateLimit });
  if (!res.ok) {
    await db.from("competition_imports").insert({ source_url: page.url, source_kind: kind, query, status: "failed", error: AI_FAILURE_TEXT[res.reason], created_by: userId });
    return { ok: false as const, error: AI_FAILURE_TEXT[res.reason] };
  }
  if (!res.data.is_competition) {
    await db.from("competition_imports").insert({ source_url: page.url, source_kind: kind, query, status: "failed", error: "AI อ่านแล้วเห็นว่าหน้านี้ไม่ใช่ประกาศการแข่งขัน", created_by: userId });
    return { ok: false as const, error: "หน้านี้ไม่ใช่ประกาศการแข่งขัน" };
  }
  // Search results often link through redirects, so check again with the page's final address and title.
  const f = res.data.fields;
  if (ai.isKnown && (ai.isKnown(page.url, f.title) || ai.isKnown(f.official_url, f.title))) return { ok: false as const, duplicate: true as const, error: "มีในระบบแล้ว" };
  const { error } = await db.from("competition_imports").insert({
    source_url: page.url, source_kind: kind, query, status: "pending", data: res.data.fields as never, skill_suggestions: res.data.suggestions as never, model: res.model, created_by: userId,
  });
  if (error) return { ok: false as const, error: friendlyDbError(error) };
  return { ok: true as const, title: f.title, url: f.official_url || page.url };
}

const normUrl = (u: string) => u.trim().replace(/[#?].*$/, "").replace(/\/+$/, "").replace(/^https?:\/\/(www\.)?/i, "").toLowerCase();
const normTitle = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Search the web and return page URLs that are not already competitions or
 * imports (pending, approved, or rejected by an admin, so a rejected page is not
 * suggested again every day).
 */
export async function findNewCompetitionPages(db: AiDb, aiUserId: string, query: string, level: "high_school" | "university" | "any", max: number, ai: AiOpts & { skipRejected?: boolean } = {}) {
  const found = await searchCompetitions(aiUserId, query, level, max, { db: ai.aiDb, rateLimit: ai.rateLimit });
  if (!found.ok) return found;
  const statuses = ai.skipRejected ? ["pending", "approved", "rejected"] : ["pending", "approved"];
  const [{ data: comps }, { data: imps }] = await Promise.all([
    db.from("competitions").select("official_url,title"),
    db.from("competition_imports").select("source_url,data").in("status", statuses),
  ]);
  const known = new Set([
    ...(comps ?? []).map((c) => c.official_url ?? ""),
    ...(imps ?? []).flatMap((i) => [i.source_url, String((i.data as { official_url?: string } | null)?.official_url ?? "")]),
  ].filter(Boolean).map(normUrl));
  const knownTitles = new Set([
    ...(comps ?? []).map((c) => c.title),
    ...(imps ?? []).map((i) => String((i.data as { title?: string } | null)?.title ?? "")),
  ].filter(Boolean).map(normTitle));
  const urls = [...new Set(found.candidates
    .filter((c) => c.url && !known.has(normUrl(c.url)) && !knownTitles.has(normTitle(c.title)))
    .map((c) => c.url))];
  const fallback = found.sources.map((s) => s.url).filter((u) => !urls.includes(u));
  const isKnown = (url: string, title: string) => (!!url && known.has(normUrl(url))) || (!!title && knownTitles.has(normTitle(title)));
  const remember = (url: string, title: string) => { if (url) known.add(normUrl(url)); if (title) knownTitles.add(normTitle(title)); };
  return { ok: true as const, targets: (urls.length ? urls : fallback).slice(0, max), isKnown, remember };
}
