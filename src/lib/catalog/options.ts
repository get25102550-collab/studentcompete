import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { CAREERS, COMP_CATEGORIES, SKILL_GOALS } from "@/lib/options";

export type ListKind = "career" | "skill_goal" | "comp_category";
export type EntryKind = ListKind | "skill";

export const KIND_LABEL: Record<EntryKind, string> = {
  career: "อาชีพหรือสายที่สนใจ",
  skill_goal: "ทักษะที่อยากพัฒนา",
  comp_category: "หมวดการแข่งขัน",
  skill: "ทักษะที่แนะนำ (ใช้คำนวณความพร้อม)",
};
export const isEntryKind = (k: string): k is EntryKind => k in KIND_LABEL;

const BASE: Record<ListKind, readonly string[]> = { career: CAREERS, skill_goal: SKILL_GOALS, comp_category: COMP_CATEGORIES };

/**
 * The pick lists students and admins see: the built-in entries plus those an
 * admin approved. Approved entries are added at the end, before "ยังไม่แน่ใจ".
 */
export const getOptionLists = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("option_entries").select("kind,value,label_en").eq("status", "approved").neq("kind", "skill").order("created_at");
  const extra: Record<ListKind, string[]> = { career: [], skill_goal: [], comp_category: [] };
  const en: Record<string, string> = {};
  for (const r of data ?? []) {
    const k = r.kind as ListKind;
    if (!extra[k] || BASE[k].includes(r.value) || extra[k].includes(r.value)) continue;
    extra[k].push(r.value);
    if (r.label_en && r.label_en !== r.value) en[r.value] = r.label_en;
  }
  const careers = [...CAREERS.filter((c) => c !== "ยังไม่แน่ใจ"), ...extra.career, ...(CAREERS.includes("ยังไม่แน่ใจ") ? ["ยังไม่แน่ใจ"] : [])];
  return {
    careers,
    skillGoals: [...SKILL_GOALS, ...extra.skill_goal],
    compCategories: [...COMP_CATEGORIES, ...extra.comp_category],
    /** Thai → English for approved entries, for English mode. */
    en,
  };
});

export function baseList(kind: ListKind) { return BASE[kind]; }
