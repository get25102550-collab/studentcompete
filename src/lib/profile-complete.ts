import { realNameProblem } from "@/lib/real-name";

type ProfileFields = {
  full_name: string | null;
  full_name_en?: string | null;
  education_level: string | null;
  institution: string | null;
  academic_year: number | null;
  onboarding_completed_at: string | null;
};

/**
 * A sign-up only counts once every required field is filled and the name is a
 * real first + last name. Accounts made before these rules (or that left the
 * form half done) are sent back to the first onboarding step to finish it.
 */
export function profileIsComplete(p: ProfileFields) {
  return !!p.onboarding_completed_at && missingProfileFields(p).length === 0;
}

/** Required step-1 fields that are empty or invalid. */
export function missingProfileFields(p: ProfileFields): string[] {
  const missing: string[] = [];
  if (realNameProblem(p.full_name)) missing.push("full_name");
  if (realNameProblem(p.full_name_en)) missing.push("full_name_en");
  if (!p.education_level) missing.push("education_level");
  if (!p.institution || p.institution.trim().length < 2) missing.push("institution");
  if (!p.academic_year) missing.push("academic_year");
  return missing;
}
