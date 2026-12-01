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
  ai: AiOpts & { aiUserId: string; isKnown?: (url: string, title: string) => boolean; auto?: boolean }) {
  // Scheduled runs: transient failures (fetch, AI quota) are not stored, so the page is retried next day;
  // pages that are not competitions or already closed are stored as "rejected" so they are never read again.
  const skip = async (source_url: string, error: string) => {
    if (ai.auto) await db.from("competition_imports").insert({ source_url, source_kind: kind, query, status: "rejected", error, created_by: userId });
    return { ok: false as const, closed: true as const, error };
  };
  const page = await fetchPage(url);
  // A 4xx answer (not found, forbidden) will not change tomorrow; anything else is retried.
  if (ai.auto && !page.ok) return /ตอบกลับ 4\d\d/.test(page.error) ? skip(url, page.error) : { ok: false as const, error: page.error };
  if (!page.ok) {
    await db.from("competition_imports").insert({ source_url: url, source_kind: kind, query, status: "failed", error: page.error, created_by: userId });
    return { ok: false as const, error: page.error };
  }
  // Scheduled runs keep the address they found (listing links may redirect), so tomorrow's dedupe sees it.
  const src = ai.auto ? url : page.url;
  const { domains } = await getCatalog();
  const res = await extractCompetition(ai.aiUserId, page, domains, (await getOptionLists()).compCategories, { db: ai.aiDb, rateLimit: ai.rateLimit });
  if (ai.auto && !res.ok) return { ok: false as const, error: AI_FAILURE_TEXT[res.reason], reason: res.reason };
  if (!res.ok) {
    await db.from("competition_imports").insert({ source_url: page.url, source_kind: kind, query, status: "failed", error: AI_FAILURE_TEXT[res.reason], created_by: userId });
    return { ok: false as const, error: AI_FAILURE_TEXT[res.reason] };
  }
  if (ai.auto && !res.data.is_competition) return skip(src, "AI อ่านแล้วเห็นว่าหน้านี้ไม่ใช่ประกาศการแข่งขัน");
  if (ai.auto && res.data.fields.deadline && res.data.fields.deadline < new Date().toISOString().slice(0, 10)) return skip(src, "ปิดรับสมัครแล้ว");
  if (!res.data.is_competition) {
    await db.from("competition_imports").insert({ source_url: page.url, source_kind: kind, query, status: "failed", error: "AI อ่านแล้วเห็นว่าหน้านี้ไม่ใช่ประกาศการแข่งขัน", created_by: userId });
    return { ok: false as const, error: "หน้านี้ไม่ใช่ประกาศการแข่งขัน" };
  }
  // Search results often link through redirects, so check again with the page's final address and title.
  const f = res.data.fields;
  if (ai.isKnown && (ai.isKnown(page.url, f.title) || ai.isKnown(f.official_url, f.title))) {
    if (ai.auto) await skip(src, "ซ้ำกับรายการที่มีอยู่แล้ว");
    return { ok: false as const, duplicate: true as const, error: "มีในระบบแล้ว" };
  }
  const { error } = await db.from("competition_imports").insert({
    source_url: src, source_kind: kind, query, status: "pending", data: res.data.fields as never, skill_suggestions: res.data.suggestions as never, model: res.model, created_by: userId,
  });
  if (error) return { ok: false as const, error: friendlyDbError(error) };
  return { ok: true as const, title: f.title, url: f.official_url || page.url };
}

const normUrl = (u: string) => u.trim().replace(/#.*$/, "").replace(/\/+$/, "").replace(/^https?:\/\/(www\.)?/i, "").toLowerCase();
const normTitle = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Search the web and return page URLs that are not already competitions or
 * imports (pending, approved, or rejected by an admin, so a rejected page is not
 * suggested again every day).
 */
/**
 * Addresses and titles already in the system: competitions, plus imports in the
 * given statuses. Used to skip pages before spending an AI call on them.
 */
export async function knownCompetitions(db: AiDb, statuses: string[]) {
  const [{ data: comps }, { data: imps }] = await Promise.all([
    db.from("competitions").select("official_url,title"),
    db.from("competition_imports").select("source_url,data").in("status", statuses),
  ]);
  const known = new Set([
    ...(comps ?? []).map((c) => c.official_url ?? ""),
    ...(imps ?? []).flatMap((i) => [i.source_url ?? "", String((i.data as { official_url?: string } | null)?.official_url ?? "")]),
  ].filter(Boolean).map(normUrl));
  const knownTitles = new Set([
    ...(comps ?? []).map((c) => c.title),
    ...(imps ?? []).map((i) => String((i.data as { title?: string } | null)?.title ?? "")),
  ].filter(Boolean).map(normTitle));
  return {
    isKnown: (url: string, title: string) => (!!url && known.has(normUrl(url))) || (!!title && knownTitles.has(normTitle(title))),
    remember: (url: string, title: string) => { if (url) known.add(normUrl(url)); if (title) knownTitles.add(normTitle(title)); },
  };
}

export async function findNewCompetitionPages(db: AiDb, aiUserId: string, query: string, level: "high_school" | "university" | "any", max: number, ai: AiOpts & { skipRejected?: boolean } = {}) {
  const found = await searchCompetitions(aiUserId, query, level, max, { db: ai.aiDb, rateLimit: ai.rateLimit });
  if (!found.ok) return found;
  const { isKnown, remember } = await knownCompetitions(db, ai.skipRejected ? ["pending", "approved", "rejected"] : ["pending", "approved"]);
  const urls = [...new Set(found.candidates.filter((c) => c.url && !isKnown(c.url, c.title)).map((c) => c.url))];
  const fallback = found.sources.map((s) => s.url).filter((u) => !urls.includes(u));
  return { ok: true as const, targets: (urls.length ? urls : fallback).slice(0, max), isKnown, remember };
}
