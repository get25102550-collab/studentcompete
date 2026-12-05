import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { nameKey } from "@/lib/real-name";

/** Same normalisation as public.normalize_name() in the database. */
export function normalizeName(n: string) {
  return n.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * True when another account already uses this full name (case and spacing
 * ignored). Runs with the service role on the server only, so anonymous
 * visitors cannot query the list of names. The unique index in the database is
 * the real guarantee; this check just gives a clear message first.
 */
export async function isFullNameTaken(fullName: string, exceptUserId?: string) {
  const name = normalizeName(fullName);
  if (!name) return false;
  let admin;
  try { admin = createAdminClient(); } catch { return false; }
  // Migration 35: compare without spaces, dots, dashes or invisible characters,
  // so "สมชาย ใจดี" and "สมชายใจดี" count as the same person.
  const rpc = await admin.rpc("full_name_taken" as never, { p_name: fullName, p_except: exceptUserId ?? null } as never);
  if (!rpc.error) return rpc.data === true;
  if (!/full_name_taken|PGRST202|42883/.test(`${rpc.error.code} ${rpc.error.message}`)) console.error("[accounts] name check", rpc.error.code, rpc.error.message);
  // ilike without wildcards = case-insensitive equality; escape % and _.
  const pattern = fullName.trim().replace(/\s+/g, " ").replace(/[\\%_]/g, (c) => "\\" + c);
  const { data, error } = await admin.from("profiles").select("id,full_name").ilike("full_name", pattern).limit(5);
  if (error) { console.error("[accounts] name check", error.code, error.message); return false; }
  return (data ?? []).some((r) => r.id !== exceptUserId && (normalizeName(r.full_name ?? "") === name || nameKey(r.full_name ?? "") === nameKey(fullName)));
}
