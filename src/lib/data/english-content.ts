import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isMissingColumn } from "@/lib/action";
import { getLocale } from "@/lib/i18n/server";

/**
 * Optional English title and description that an admin wrote for a competition or
 * camp (migration 20261204000030). Read and saved on their own queries, like extra
 * links, so every page keeps working before the migration has been run: reads then
 * return nothing and the Thai original is shown.
 */
export type EnglishTable = "competitions" | "camps";
export type EnglishContent = { title_en: string | null; description_en: string | null };

const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** The English version of one listing, or null when there is none. */
export const getEnglishContent = cache(async (table: EnglishTable, id: string): Promise<EnglishContent | null> => {
  const db = (await createClient()) as unknown as SupabaseClient;
  const { data, error } = await db.from(table).select("title_en,description_en").eq("id", id).maybeSingle();
  if (error || !data) return null;
  const r = data as { title_en?: unknown; description_en?: unknown };
  const out = { title_en: clean(r.title_en), description_en: clean(r.description_en) };
  return out.title_en || out.description_en ? out : null;
});

/**
 * Thai title → English title for every listing that has one, for the page translator,
 * so cards, lists and team pages show the English title wherever the Thai one appears.
 */
export const getEnglishTitlePairs = cache(async (): Promise<Record<string, string>> => {
  const db = (await createClient()) as unknown as SupabaseClient;
  const pairs: Record<string, string> = {};
  const res = await Promise.all((["competitions", "camps"] as const).map((t) =>
    db.from(t).select("title,title_en").not("title_en", "is", null).limit(2000)));
  for (const { data, error } of res) {
    if (error) continue;
    for (const r of (data ?? []) as { title?: string; title_en?: string | null }[]) {
      const en = clean(r.title_en);
      if (r.title && en) pairs[r.title.replace(/\s+/g, " ").trim()] = en;
    }
  }
  return pairs;
});

/** Title pairs in English mode, nothing in Thai mode (so Thai visitors make no extra query). */
export async function englishTitlePairsForLocale(): Promise<Record<string, string>> {
  return (await getLocale()) === "en" ? getEnglishTitlePairs() : {};
}

export function englishFromForm(fd: FormData): EnglishContent {
  const v = (k: string) => clean(fd.get(k));
  return { title_en: v("title_en"), description_en: v("description_en") };
}

/** Field errors for the English fields, or null when they are fine. */
export function checkEnglish(e: EnglishContent): Record<string, string> | null {
  if (e.title_en && e.title_en.length > 200) return { title_en: "ไม่เกิน 200 ตัวอักษร" };
  if (e.description_en && e.description_en.length > 4000) return { description_en: "ไม่เกิน 4,000 ตัวอักษร" };
  return null;
}

/** Saves the English fields on their own update. Returns a note for the "saved" message. */
export async function saveEnglishContent(supabase: unknown, table: EnglishTable, id: string, e: EnglishContent): Promise<string> {
  const db = supabase as SupabaseClient;
  const { error } = await db.from(table).update(e).eq("id", id);
  if (!error) return "";
  if (isMissingColumn(error, "title_en") || isMissingColumn(error, "description_en")) {
    return e.title_en || e.description_en ? " (ยังบันทึกชื่อและคำอธิบายภาษาอังกฤษไม่ได้ ต้องรัน migration ภาษาอังกฤษในฐานข้อมูลก่อน)" : "";
  }
  return " · บันทึกฉบับภาษาอังกฤษไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง";
}
