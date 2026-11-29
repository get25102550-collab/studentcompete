"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOnboardedUser } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, type ActionState } from "@/lib/action";
import { selfSkillSchema, str } from "@/lib/validation";
import { getCatalog, getMyLatestResults } from "@/lib/data/skills";
import { explainResult } from "@/lib/ai/features";
import { AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { levelName, toLevelState, numericLevel } from "@/lib/domain/levels";
import { planLearningPath } from "@/lib/domain/learning-path";

export async function setSelfLevel(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = selfSkillSchema.safeParse({ skill_id: str(fd, "skill_id"), self_level: str(fd, "self_level") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { skill_id, self_level } = parsed.data;
  const { error } = self_level === 0
    ? await supabase.from("user_skills").delete().eq("user_id", user.id).eq("skill_id", skill_id)
    : await supabase.from("user_skills").upsert({ user_id: user.id, skill_id, self_level, updated_at: new Date().toISOString() });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/skills/${skill_id}`);
  return { ok: true, message: "บันทึกระดับที่ประเมินตนเองแล้ว (แสดงแยกจากผลการประเมิน)" };
}

export async function explainLatest(skillId: number): Promise<ActionState> {
  const { user, profile } = await requireOnboardedUser();
  const [{ byId }, results] = await Promise.all([getCatalog(), getMyLatestResults(user.id)]);
  const r = results.get(skillId);
  if (!r) return { error: "ยังไม่มีผลประเมินของทักษะนี้" };
  const supabase = await createClient();
  const { data: rubric } = await supabase.from("rubric_versions").select("version,descriptors").eq("id", r.rubric_version_id).single();
  const { data: ev } = await supabase.from("skill_evidence").select("title,kind").eq("user_id", user.id).eq("skill_id", skillId);
  const res = await explainResult(user.id, r.id, {
    skill: byId.get(skillId)?.name_th, level: levelName(toLevelState(r)), method: r.method, knowledge_pct: r.knowledge_pct, application_pct: r.application_pct,
    rationale: r.rationale, rubric_version: rubric?.version, rubric_descriptors: rubric?.descriptors, evidence: ev ?? [], education_level: profile.education_level,
  });
  if (!res.ok) return { error: AI_FAILURE_TEXT[res.reason] };
  revalidatePath(`/skills/${skillId}`);
  return { ok: true };
}

export async function createLearningPath(fd: FormData) {
  const { user, profile } = await requireOnboardedUser();
  const skillId = Number(str(fd, "skill_id"));
  const target = Math.min(4, Math.max(1, Number(str(fd, "target_level")) || 0));
  const { byId } = await getCatalog();
  const skill = byId.get(skillId);
  if (!skill || !target) redirect("/skills/gaps");
  const results = await getMyLatestResults(user.id);
  const r = results.get(skillId);
  const from = numericLevel(toLevelState(r));
  const supabase = await createClient();
  const [{ data: resources }, { count: practical }] = await Promise.all([
    supabase.from("learning_resources").select("id,title,provider,kind,level_from,level_to,education_level").eq("skill_id", skillId),
    supabase.from("assessments").select("id", { count: "exact", head: true }).eq("skill_id", skillId).eq("kind", "practical"),
  ]);
  const steps = planLearningPath({ skillName: skill.name_th, fromLevel: from, targetLevel: Math.max(target, from + 1 > 4 ? 4 : from + 1), resources: resources ?? [], educationLevel: profile.education_level, hasPracticalTask: (practical ?? 0) > 0 });

  // One active path per skill: archive the previous one (kept for history).
  await supabase.from("learning_paths").update({ archived_at: new Date().toISOString() }).eq("user_id", user.id).eq("skill_id", skillId).is("archived_at", null);
  const { data: path, error } = await supabase.from("learning_paths").insert({ user_id: user.id, skill_id: skillId, from_level: from, target_level: Math.max(target, Math.min(4, from + 1)), based_on_result_id: r?.id ?? null }).select("id").single();
  if (error || !path) throw new Error(friendlyDbError(error));
  await supabase.from("learning_path_steps").insert(steps.map((s, i) => ({ ...s, path_id: path.id, sort: i + 1 })));
  revalidatePath("/learning-path");
  redirect("/learning-path?created=1");
}
