import "server-only";
import { createClient } from "@/lib/supabase/server";
import { aiConfigured } from "@/lib/ai/gemini";
import { estimateLevels } from "@/lib/ai/features";
import type { LevelEstimate } from "@/lib/ai/schemas";

type SkillRef = { id: number; name_th: string };

/**
 * What the AI is given to estimate each skill's level: the current rubric and the
 * student's evidence for that skill. Built the same way for one or many skills so
 * the cache key matches everywhere.
 */
async function estimateInputs(userId: string, skills: SkillRef[], educationLevel: string | null) {
  if (!skills.length) return [];
  const supabase = await createClient();
  const ids = skills.map((s) => s.id);
  const [{ data: ev }, { data: rubrics }] = await Promise.all([
    supabase.from("skill_evidence")
      .select("skill_id,kind,title,description,url,projects(title,description,role),certificates(title,issuer),competition_entries(competition_name,result,team_name)")
      .eq("user_id", userId).in("skill_id", ids).order("created_at").order("id"),
    supabase.from("rubric_versions").select("skill_id,descriptors").in("skill_id", ids).eq("is_current", true),
  ]);
  const bySkill = new Map<number, Omit<NonNullable<typeof ev>[number], "skill_id">[]>();
  for (const { skill_id, ...row } of ev ?? []) {
    const list = bySkill.get(skill_id) ?? [];
    if (list.length < 20) list.push(row);
    bySkill.set(skill_id, list);
  }
  const rubricOf = new Map((rubrics ?? []).map((r) => [r.skill_id, r.descriptors]));
  return skills
    .map((s) => ({ skillId: s.id, input: { skill: s.name_th, rubric_descriptors: rubricOf.get(s.id) ?? null, education_level: educationLevel, evidence: bySkill.get(s.id) ?? [] } }))
    .filter((e) => e.input.evidence.length > 0);
}

/**
 * Levels estimated from portfolio evidence for the given (not yet assessed) skills.
 * Cached estimates are reused; all missing ones are made in one AI call and saved.
 */
export async function getLevelEstimates(userId: string, skills: SkillRef[], educationLevel: string | null): Promise<Map<number, LevelEstimate>> {
  if (!aiConfigured() || !skills.length) return new Map();
  try {
    return await estimateLevels(userId, await estimateInputs(userId, skills, educationLevel));
  } catch (e) {
    console.error("[level-estimate]", (e as Error).message);
    return new Map();
  }
}

export type EstimateOutcome = { ok: true; data: LevelEstimate } | { ok: false };

export async function getLevelEstimate(userId: string, skill: SkillRef, educationLevel: string | null): Promise<EstimateOutcome> {
  const m = await getLevelEstimates(userId, [skill], educationLevel);
  const e = m.get(skill.id);
  return e ? { ok: true, data: e } : { ok: false };
}
