import "server-only";
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";
import { isWellFormedReferralCode, normalizeReferralCode } from "@/lib/referral";

/**
 * Looks up the account a referral code belongs to (service role, server only,
 * so visitors cannot list handles of private profiles). Returns the user id.
 * `undefined` means the check could not run (no service key); callers then let
 * the database trigger decide.
 */
export async function findReferrer(raw: string | null | undefined): Promise<string | null | undefined> {
  const code = normalizeReferralCode(raw);
  if (!code || !isWellFormedReferralCode(code)) return null;
  let admin;
  try { admin = createAdminClient(); } catch { return undefined; }
  const { data, error } = await admin.from("profiles").select("id").eq("public_handle", code).maybeSingle();
  if (error) { console.error("[referral] lookup", error.code, error.message); return undefined; }
  return data?.id ?? null;
}

/** Origin of the current request (so preview and production links point to themselves). */
export async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return SITE_URL;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
}

export type ReferralRow = { id: string; name: string | null; status: "pending" | "successful"; created_at: string; qualified_at: string | null };
export type ReferralSummary = {
  ready: boolean;
  rows: ReferralRow[];
  successful: number;
  pending: number;
  points: number;
  hasBadge: boolean;
};

/** Everything the Referral Center shows, read with the user's own session (RLS). */
export async function getMyReferralSummary(userId: string): Promise<ReferralSummary> {
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const [refs, pts, badge] = await Promise.all([
    supabase.rpc("my_referrals"),
    supabase.from("point_transactions").select("points").eq("user_id", userId),
    supabase.from("user_badges").select("badge").eq("user_id", userId).eq("badge", "referral").maybeSingle(),
  ]);
  const ready = !refs.error && !pts.error;
  if (refs.error) console.error("[referral] history", refs.error.code, refs.error.message);
  const rows = ((refs.data ?? []) as ReferralRow[]);
  const successful = rows.filter((r) => r.status === "successful").length;
  return {
    ready,
    rows,
    successful,
    pending: rows.length - successful,
    points: ((pts.data ?? []) as { points: number }[]).reduce((a, r) => a + r.points, 0),
    hasBadge: !!badge.data,
  };
}

/** True when the user holds the Referral Badge (own session). */
export async function hasReferralBadge(userId: string) {
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const { data } = await supabase.from("user_badges").select("badge").eq("user_id", userId).eq("badge", "referral").maybeSingle();
  return !!data;
}
