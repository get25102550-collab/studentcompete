import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailKind } from "./templates";
import { PREF_FOR } from "./jobs";

export type PrefFlags = { admin_news: boolean; daily_digest: boolean; team_updates: boolean; assessment_reminder: boolean; saved_competitions: boolean };
export const PREF_KEYS = ["admin_news", "daily_digest", "team_updates", "assessment_reminder", "saved_competitions"] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isToken = (t: string | null | undefined): t is string => !!t && UUID.test(t);
export const isKind = (k: string | null | undefined): k is EmailKind => !!k && k in PREF_FOR;

/**
 * Preferences looked up by the secret token in the email links, so a student can
 * unsubscribe without signing in. The token only reaches the student's inbox.
 */
export async function prefsByToken(token: string) {
  if (!isToken(token)) return null;
  const { data } = await createAdminClient().from("email_preferences")
    .select("admin_news,daily_digest,team_updates,assessment_reminder,saved_competitions").eq("unsubscribe_token", token).maybeSingle();
  return data;
}

export async function updatePrefsByToken(token: string, patch: Partial<PrefFlags>) {
  if (!isToken(token)) return false;
  const { data, error } = await createAdminClient().from("email_preferences").update(patch).eq("unsubscribe_token", token).select("user_id");
  if (error) console.error("[email prefs]", error.message);
  return !error && !!data?.length;
}
