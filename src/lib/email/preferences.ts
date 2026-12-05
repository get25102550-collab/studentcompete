import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailKind } from "./templates";
import { PREF_FOR } from "./jobs";
import { isMissingColumn } from "@/lib/action";

export type PrefFlags = { admin_news: boolean; daily_digest: boolean; team_updates: boolean; assessment_reminder: boolean; saved_competitions: boolean; referral_invites: boolean };
export const PREF_KEYS = ["admin_news", "daily_digest", "team_updates", "assessment_reminder", "saved_competitions", "referral_invites"] as const;

/** The switches only (never the unsubscribe token), from a row read with select("*"). referral_invites is missing before migration 37. */
export function pickPrefs(row: Record<string, unknown> | null | undefined): (Omit<PrefFlags, "referral_invites"> & { referral_invites?: boolean }) | null {
  if (!row) return null;
  const out: Record<string, boolean> = {};
  for (const k of PREF_KEYS) if (typeof row[k] === "boolean") out[k] = row[k] as boolean;
  return out as Omit<PrefFlags, "referral_invites"> & { referral_invites?: boolean };
}

/** Retry an update without referral_invites when the column does not exist yet (migration 37 not run). */
export async function updateWithoutMissingReferralPref<T extends { error: { message?: string; code?: string } | null }>(patch: Partial<PrefFlags>, run: (p: Partial<PrefFlags>) => PromiseLike<T>): Promise<T> {
  const first = await run(patch);
  if (first.error && "referral_invites" in patch && isMissingColumn(first.error, "referral_invites")) {
    const rest = { ...patch };
    delete rest.referral_invites;
    return Object.keys(rest).length ? run(rest) : first;
  }
  return first;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isToken = (t: string | null | undefined): t is string => !!t && UUID.test(t);
export const isKind = (k: string | null | undefined): k is EmailKind => !!k && k in PREF_FOR;

/**
 * Preferences looked up by the secret token in the email links, so a student can
 * unsubscribe without signing in. The token only reaches the student's inbox.
 */
export async function prefsByToken(token: string) {
  if (!isToken(token)) return null;
  const { data } = await createAdminClient().from("email_preferences").select("*").eq("unsubscribe_token", token).maybeSingle();
  return pickPrefs(data);
}

export async function updatePrefsByToken(token: string, patch: Partial<PrefFlags>) {
  if (!isToken(token)) return false;
  const db = createAdminClient();
  const { data, error } = await updateWithoutMissingReferralPref(patch, (p) => db.from("email_preferences").update(p as never).eq("unsubscribe_token", token).select("user_id"));
  if (error) console.error("[email prefs]", error.message);
  return !error && !!data?.length;
}
