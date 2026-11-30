import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser, isAdmin, requireOnboardedUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import type { Json } from "@/lib/database.types";
type JsonValue = NonNullable<Json>;
import type { Blueprint, Objective } from "./types";
import { DEFAULT_SETTINGS, type Settings } from "./stats";

export type Admin = ReturnType<typeof createAdminClient>;

/**
 * True once the question-bank migration has been applied. Until then every
 * new page shows a "not set up yet" notice and the rest of the site is untouched.
 */
export const bankReady = cache(async () => {
  try {
    const { error } = await createAdminClient().from("assessment_blueprints").select("id", { head: true, count: "exact" }).limit(1);
    return !error;
  } catch {
    return false;
  }
});

/** Admins and question reviewers. */
export const isQuestionReviewer = cache(async () => {
  if (await isAdmin()) return true;
  const user = await getSessionUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data, error } = await supabase.from("question_reviewers").select("user_id").eq("user_id", user.id).maybeSingle();
  return !error && !!data;
});

export async function requireReviewer() {
  if (!(await getSessionUser())) redirect("/admin/login");
  const ctx = await requireOnboardedUser();
  if (!(await isQuestionReviewer())) redirect("/dashboard");
  return ctx;
}

export async function audit(admin: Admin, actorId: string | null, action: string, entity: string, entityId: string | number | null, details: Record<string, unknown> = {}) {
  const { error } = await admin.from("calibration_audit_logs").insert({ actor_id: actorId, action, entity, entity_id: entityId == null ? null : String(entityId), details: details as JsonValue });
  if (error) console.error("[audit]", error.message);
}

export async function getSettings(admin: Admin): Promise<Settings & { auto_approve_validated: boolean }> {
  const { data } = await admin.from("calibration_settings").select("*").maybeSingle();
  return {
    preliminary_from: data?.preliminary_from ?? DEFAULT_SETTINGS.preliminary_from,
    candidate_from: data?.candidate_from ?? DEFAULT_SETTINGS.candidate_from,
    reliable_from: data?.reliable_from ?? DEFAULT_SETTINGS.reliable_from,
    min_unique_ratio: Number(data?.min_unique_ratio ?? DEFAULT_SETTINGS.min_unique_ratio),
    auto_approve_validated: data?.auto_approve_validated ?? false,
  };
}

export async function getObjective(admin: Admin, id: number): Promise<Objective | null> {
  const { data } = await admin.from("learning_objectives").select("*").eq("id", id).maybeSingle();
  return (data as Objective | null) ?? null;
}

export async function activeObjectives(admin: Admin, skillId: number, level: number): Promise<Objective[]> {
  const { data } = await admin.from("learning_objectives").select("*").eq("skill_id", skillId).eq("proficiency_level", level).eq("is_active", true).order("code");
  return (data ?? []) as Objective[];
}

export function toBlueprint(row: Record<string, unknown>): Blueprint {
  return row as unknown as Blueprint;
}

/** Objectives a blueprint covers: its explicit list, or every active objective of the skill + level. */
export async function blueprintObjectives(admin: Admin, bp: Blueprint) {
  const active = await activeObjectives(admin, bp.skill_id, bp.proficiency_level);
  if (!bp.objective_ids?.length) return active;
  return active.filter((o) => bp.objective_ids.includes(o.id));
}

export async function levelDescriptor(admin: Admin, skillId: number, level: number) {
  const { data } = await admin.from("rubric_versions").select("descriptors").eq("skill_id", skillId).eq("is_current", true).maybeSingle();
  const d = (data?.descriptors ?? {}) as Record<string, { can_do?: string }>;
  return d[String(level)]?.can_do ?? `ระดับ ${level}`;
}

/** Approved, current question versions for a skill + level (the production pool). */
export async function approvedPool(admin: Admin, skillId: number, level: number) {
  const { data: bank } = await admin.from("question_bank").select("id,objective_id,current_version_id").eq("skill_id", skillId).eq("proficiency_level", level).eq("is_retired", false).not("current_version_id", "is", null);
  const ids = (bank ?? []).map((b) => b.current_version_id!) as string[];
  if (!ids.length) return [];
  // Chunked: a long id list in one request exceeds the URL length limit and returns nothing.
  const byId = new Map<string, { id: string; difficulty: number }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await admin.from("question_versions").select("id,difficulty").in("id", ids.slice(i, i + 100)).eq("status", "approved");
    if (error) throw new Error(error.message);
    for (const v of data ?? []) byId.set(v.id, v);
  }
  return (bank ?? []).flatMap((b) => {
    const v = byId.get(b.current_version_id!);
    return v ? [{ versionId: v.id, questionId: b.id, objectiveId: b.objective_id, difficulty: v.difficulty }] : [];
  });
}
