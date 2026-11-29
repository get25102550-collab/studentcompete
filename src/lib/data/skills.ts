import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { toLevelState, type LevelState } from "@/lib/domain/levels";

export type Skill = { id: number; domain_id: number; code: string; name_th: string; name_en: string; description_th: string | null; methods: string[] };
export type Domain = { id: number; code: string; name_th: string; name_en: string; icon: string; skills: Skill[] };

export const getCatalog = cache(async () => {
  const supabase = await createClient();
  const [{ data: domains }, { data: skills }] = await Promise.all([
    supabase.from("skill_domains").select("*").order("sort"),
    supabase.from("skills").select("id,domain_id,code,name_th,name_en,description_th,methods").order("sort"),
  ]);
  const list: Domain[] = (domains ?? []).map((d) => ({ ...d, skills: (skills ?? []).filter((s) => s.domain_id === d.id) }));
  const byId = new Map((skills ?? []).map((s) => [s.id, s as Skill]));
  return { domains: list, skills: (skills ?? []) as Skill[], byId };
});

export type LatestResult = {
  id: string; skill_id: number; level: number | null; status: string; method: string; created_at: string;
  rubric_version_id: number; knowledge_pct: number | null; application_pct: number | null; rationale: string;
};

/** Latest assessment result per skill for the signed-in user (RLS limits rows to the user). */
export const getMyLatestResults = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("latest_skill_results")
    .select("id,skill_id,level,status,method,created_at,rubric_version_id,knowledge_pct,application_pct,rationale")
    .eq("user_id", userId);
  const map = new Map<number, LatestResult>();
  (data ?? []).forEach((r) => r.skill_id != null && map.set(r.skill_id, r as LatestResult));
  return map;
});

export async function getMyLevelMap(userId: string) {
  const results = await getMyLatestResults(userId);
  const m = new Map<number, LevelState>();
  results.forEach((r, k) => m.set(k, toLevelState(r)));
  return m;
}

export const getMyEvidenceCounts = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("skill_evidence").select("skill_id").eq("user_id", userId);
  const m = new Map<number, number>();
  (data ?? []).forEach((e) => m.set(e.skill_id, (m.get(e.skill_id) ?? 0) + 1));
  return m;
});

export const getMySelfLevels = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("user_skills").select("skill_id,self_level").eq("user_id", userId);
  return new Map((data ?? []).map((r) => [r.skill_id, r.self_level]));
});
