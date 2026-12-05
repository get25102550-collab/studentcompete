import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/database.types";
import { isSupabaseConfigured } from "@/lib/env";
import { missingProfileFields } from "@/lib/profile-complete";

export type Profile = Tables<"profiles">;

/**
 * Data Access Layer. Identity is always derived from the verified Supabase
 * session (auth.getUser() validates the JWT with the Auth server); never from
 * ids sent by the client.
 */
export const getSessionUser = cache(async () => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
});

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export const getMyProfile = cache(async (): Promise<Profile | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) console.error("[profile]", error.code, error.message);
  return data;
});

/** Signed-in user whose onboarding is finished; otherwise redirect. */
export async function requireOnboardedUser() {
  const user = await requireUser();
  const profile = await getMyProfile();
  // Signed in but no profile row: the database is not set up (or the row is
  // missing). Redirecting to /login would loop, because /login sends signed-in
  // users back to /dashboard. Show an explanation instead.
  if (!profile) redirect("/setup?reason=profile");
  // Admin accounts may skip the student onboarding.
  if (!profile.onboarding_completed_at && !(await isAdmin())) redirect("/onboarding");
  // Finished onboarding before the stricter rules (real first + last name, all
  // required fields): ask them to complete step 1 before using the app.
  if (profile.onboarding_completed_at && missingProfileFields(profile).length && !(await isAdmin())) redirect("/onboarding?step=1&fix=1");
  return { user, profile };
}

export const isAdmin = cache(async () => {
  const user = await getSessionUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data } = await supabase.from("app_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return !!data;
});

export async function requireAdmin() {
  if (!(await getSessionUser())) redirect("/admin/login");
  const ctx = await requireOnboardedUser();
  if (!(await isAdmin())) redirect("/dashboard");
  return ctx;
}
