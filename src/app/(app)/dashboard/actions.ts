"use server";
import { requireOnboardedUser } from "@/lib/auth";
import { getCatalog, getMyEvidenceCounts, getMyLatestResults } from "@/lib/data/skills";
import { profileInsight } from "@/lib/ai/features";
import { AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { levelName, toLevelState } from "@/lib/domain/levels";
import type { ActionState } from "@/lib/action";

export async function generateProfileInsight(): Promise<ActionState> {
  const { user, profile } = await requireOnboardedUser();
  const [{ byId }, results, ev] = await Promise.all([getCatalog(), getMyLatestResults(user.id), getMyEvidenceCounts(user.id)]);
  const input = {
    education_level: profile.education_level, academic_year: profile.academic_year, interests: profile.interests,
    skills_to_develop: profile.skills_to_develop, learning_goals: profile.learning_goals, career_interests: profile.career_interests,
    competition_categories: profile.competition_categories, experience_level: profile.experience_level,
    assessed_skills: [...results.values()].map((r) => ({ skill: byId.get(r.skill_id)?.name_th, level: levelName(toLevelState(r)), evidence_items: ev.get(r.skill_id) ?? 0 })),
  };
  const res = await profileInsight(user.id, input, true);
  if (!res.ok) return { error: AI_FAILURE_TEXT[res.reason] };
  return { ok: true, message: "วิเคราะห์เสร็จแล้ว" };
}
