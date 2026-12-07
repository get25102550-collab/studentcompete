import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailKind } from "./templates";
import { PREF_FOR } from "./jobs";
import { isMissingColumn } from "@/lib/action";

export type PrefFlags = { admin_news: boolean; daily_digest: boolean; team_updates: boolean; assessment_reminder: boolean; saved_competitions: boolean; referral_invites: boolean; portfolio_invites: boolean };
export const PREF_KEYS = ["admin_news", "daily_digest", "team_updates", "assessment_reminder", "saved_competitions", "referral_invites", "portfolio_invites"] as const;
/** Switches added by later migrations (37, 41): missing until the SQL is run. */
const LATE_KEYS = ["referral_invites", "portfolio_invites"] as const;
type LateKey = (typeof LATE_KEYS)[number];
export type PickedPrefs = Omit<PrefFlags, LateKey> & Partial<Pick<PrefFlags, LateKey>>;

/** The switches only (never the unsubscribe token), from a row read with select("*"). */
export function pickPrefs(row: Record<string, unknown> | null | undefined): PickedPrefs | null {
  if (!row) return null;
  const out: Record<string, boolean> = {};
  for (const k of PREF_KEYS) if (typeof row[k] === "boolean") out[k] = row[k] as boolean;
  return out as PickedPrefs;
}

/** Retry an update without the late switches whose columns do not exist yet (their migration not run). */
export async function updateWithoutMissingPrefs<T extends { error: { message?: string; code?: string } | null }>(patch: Partial<PrefFlags>, run: (p: Partial<PrefFlags>) => PromiseLike<T>): Promise<T> {
  let current = { ...patch };
  let res = await run(current);
  for (let i = 0; i < LATE_KEYS.length && res.error; i++) {
    const missing = LATE_KEYS.find((k) => k in current && isMissingColumn(res.error!, k));
    if (!missing) break;
    delete current[missing];
    if (!Object.keys(current).length) break;
    current = { ...current };
    res = await run(current);
  }
  return res;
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
  const { data, error } = await updateWithoutMissingPrefs(patch, (p) => db.from("email_preferences").update(p as never).eq("unsubscribe_token", token).select("user_id"));
  if (error) console.error("[email prefs]", error.message);
  return !error && !!data?.length;
}
