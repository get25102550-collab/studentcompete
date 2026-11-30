"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOnboardedUser } from "@/lib/auth";
import { str } from "@/lib/validation";
import { pathTips } from "@/lib/ai/features";
import { AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { getCatalog } from "@/lib/data/skills";
import type { ActionState } from "@/lib/action";

export async function toggleStep(fd: FormData) {
  await requireOnboardedUser();
  const supabase = await createClient();
  const id = str(fd, "step_id");
  const done = str(fd, "done") === "1";
  // RLS ensures the step belongs to one of the user's paths.
  await supabase.from("learning_path_steps").update({ completed_at: done ? new Date().toISOString() : null }).eq("id", id);
  revalidatePath("/learning-path");
}

export async function archivePath(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  await supabase.from("learning_paths").update({ archived_at: new Date().toISOString() }).eq("id", str(fd, "path_id")).eq("user_id", user.id);
  revalidatePath("/learning-path");
  revalidatePath("/assessments");
}

export async function generatePathTips(pathId: string): Promise<ActionState> {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data: p } = await supabase.from("learning_paths").select("id,skill_id,from_level,target_level,learning_path_steps(title,detail,step_kind)").eq("id", pathId).maybeSingle();
  if (!p) return { error: "ไม่พบเส้นทาง" };
  const { byId } = await getCatalog();
  const res = await pathTips(user.id, p.id, { skill: byId.get(p.skill_id)?.name_th, from_level: p.from_level, target_level: p.target_level, steps: p.learning_path_steps, education_level: profile.education_level, goals: profile.learning_goals });
  if (!res.ok) return { error: AI_FAILURE_TEXT[res.reason] };
  revalidatePath("/learning-path");
  return { ok: true };
}
