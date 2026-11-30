import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { LevelTopics } from "@/lib/domain/learning-path";

export type LevelContent = Omit<LevelTopics, "objectives"> & {
  objectives: { name: string; description: string; topics: string[] }[];
  test?: { questions: number; minutes: number | null; passPct: number };
};

/**
 * What each level of a skill covers: the rubric's "can do" plus the approved
 * learning objectives and level-test blueprint from the question bank.
 * Objectives are read with the admin client (students can't read the table
 * directly); only approved, active ones are returned.
 */
export async function getSkillContent(skillId: number): Promise<LevelContent[]> {
  const supabase = await createClient();
  const { data: rubric } = await supabase.from("rubric_versions").select("descriptors").eq("skill_id", skillId).eq("is_current", true).maybeSingle();
  const desc = (rubric?.descriptors ?? {}) as Record<string, { can_do?: string }>;
  let objectives: { subskill_name_th: string; description_th: string; allowed_topics: string[]; proficiency_level: number }[] = [];
  let blueprints: { proficiency_level: number; total_questions: number; time_limit_minutes: number | null; pass_pct: number }[] = [];
  try {
    const admin = createAdminClient();
    const [o, b] = await Promise.all([
      admin.from("learning_objectives").select("subskill_name_th,description_th,allowed_topics,proficiency_level,code").eq("skill_id", skillId).eq("is_active", true).order("code"),
      admin.from("assessment_blueprints").select("proficiency_level,total_questions,time_limit_minutes,pass_pct").eq("skill_id", skillId).eq("mode", "standardized").eq("is_active", true),
    ]);
    objectives = o.error ? [] : o.data ?? [];
    blueprints = b.error ? [] : b.data ?? [];
  } catch {
    // Question bank not installed: rubric only.
  }
  return [1, 2, 3, 4].map((level) => {
    const bp = blueprints.find((x) => x.proficiency_level === level);
    return {
      level,
      canDo: desc[String(level)]?.can_do,
      objectives: objectives.filter((x) => x.proficiency_level === level).map((x) => ({ name: x.subskill_name_th, description: x.description_th, topics: x.allowed_topics ?? [] })),
      test: bp ? { questions: bp.total_questions, minutes: bp.time_limit_minutes, passPct: bp.pass_pct } : undefined,
    };
  });
}
