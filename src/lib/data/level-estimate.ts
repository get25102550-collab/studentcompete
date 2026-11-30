import "server-only";
import { createClient } from "@/lib/supabase/server";
import { aiConfigured } from "@/lib/ai/gemini";
import { cachedLevelEstimate, estimateLevel } from "@/lib/ai/features";
import type { LevelEstimate } from "@/lib/ai/schemas";

/** What the AI is given to estimate a level: the skill's current rubric and the student's evidence for it. */
async function estimateInput(userId: string, skill: { id: number; name_th: string }, educationLevel: string | null) {
  const supabase = await createClient();
  const [{ data: ev }, { data: rubric }] = await Promise.all([
    supabase.from("skill_evidence")
      .select("kind,title,description,url,projects(title,description,role),certificates(title,issuer),competition_entries(competition_name,result,team_name)")
      .eq("user_id", userId).eq("skill_id", skill.id).order("created_at").limit(20),
    supabase.from("rubric_versions").select("descriptors").eq("skill_id", skill.id).eq("is_current", true).maybeSingle(),
  ]);
  return { skill: skill.name_th, rubric_descriptors: rubric?.descriptors ?? null, education_level: educationLevel, evidence: ev ?? [] };
}

export type EstimateOutcome = { ok: true; data: LevelEstimate } | { ok: false; reason: "failed" | "not_generated" };

/**
 * Level estimated from portfolio evidence (only meaningful before any assessment).
 * With generate=false only a cached estimate for the current evidence is returned.
 */
export async function getLevelEstimate(userId: string, skill: { id: number; name_th: string }, educationLevel: string | null, generate: boolean): Promise<EstimateOutcome> {
  if (!aiConfigured()) return { ok: false, reason: "not_generated" };
  const input = await estimateInput(userId, skill, educationLevel);
  if (!input.evidence.length) return { ok: false, reason: "not_generated" };
  if (!generate) {
    const cached = await cachedLevelEstimate(userId, skill.id, input);
    return cached ? { ok: true, data: cached } : { ok: false, reason: "not_generated" };
  }
  const res = await estimateLevel(userId, skill.id, input);
  return res.ok ? { ok: true, data: res.data } : { ok: false, reason: "failed" };
}
