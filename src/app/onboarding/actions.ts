"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, isMissingColumn, isNameConflict, NAME_IN_USE, type ActionState } from "@/lib/action";
import { list, onboardingStep1, onboardingStep2, onboardingStep3, str } from "@/lib/validation";

export async function saveStep1(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = onboardingStep1.safeParse({
    full_name: str(fd, "full_name"), full_name_en: str(fd, "full_name_en"), education_level: str(fd, "education_level") || undefined,
    institution: str(fd, "institution"), faculty: str(fd, "faculty"), academic_year: str(fd, "academic_year") || undefined,
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  let { error } = await supabase.from("profiles").update({ ...parsed.data, onboarding_step: 2 }).eq("id", user.id);
  // Before migration 15 the English name column does not exist; save the rest.
  if (isMissingColumn(error, "full_name_en")) {
    const { full_name_en: _en, ...rest } = parsed.data; void _en;
    ({ error } = await supabase.from("profiles").update({ ...rest, onboarding_step: 2 }).eq("id", user.id));
  }
  if (error) return isNameConflict(error) ? { fieldErrors: { full_name: NAME_IN_USE } } : { error: friendlyDbError(error) };
  redirect("/onboarding?step=2");
}

export async function saveStep2(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = onboardingStep2.safeParse({
    interests: list(fd, "interests"), skills_to_develop: list(fd, "skills_to_develop"),
    learning_goals: str(fd, "learning_goals"), career_interests: list(fd, "career_interests"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ ...parsed.data, onboarding_step: 3 }).eq("id", user.id);
  if (error) return { error: friendlyDbError(error) };
  redirect("/onboarding?step=3");
}

export async function saveStep3(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = onboardingStep3.safeParse({
    competition_categories: list(fd, "competition_categories"),
    competition_formats: list(fd, "competition_formats"),
    team_preference: str(fd, "team_preference") || undefined,
    experience_level: str(fd, "experience_level") || undefined,
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ ...parsed.data, onboarding_step: 4, onboarding_completed_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) return { error: friendlyDbError(error) };
  // Drop cached route results (e.g. an earlier /dashboard -> /onboarding redirect)
  // so the browser does not bounce between the two pages.
  revalidatePath("/", "layout");
  redirect("/dashboard?welcome=1");
}
