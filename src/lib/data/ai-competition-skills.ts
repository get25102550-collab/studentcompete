import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured, type AiDb } from "@/lib/ai/gemini";
import { analyzeCompetitionSkills, type CompetitionForAi } from "@/lib/ai/competitions";
import { getCatalog } from "@/lib/data/skills";
import { storeSkillSuggestions } from "@/app/(app)/admin/ai-store";

/**
 * skillId is the catalog skill, or a negative number for a skill the AI proposed
 * that is not in the catalog yet (shown by name; no assessed level to compare).
 */
export type AiSkill = { skillId: number; name: string; required: number; reason: string };

const COMP_AI_COLS = "id,title,organizer,category,description,eligibility_levels,eligibility_note,format,team_size_min,team_size_max";

/** The account that AI work with no signed-in user is counted against: the first admin. */
async function systemActor(admin: AiDb) {
  const { data } = await admin.from("app_admins").select("user_id").order("created_at").limit(1);
  return data?.[0]?.user_id ?? null;
}

/** Analyse one competition and store the suggestions (pending, for students and admin review). */
async function analyseAndStore(admin: AiDb, competitionId: string, competition: CompetitionForAi, userId: string, system: boolean) {
  const { domains } = await getCatalog();
  const res = await analyzeCompetitionSkills(userId, competition, domains, system ? 60 : undefined, system ? admin : undefined);
  if (!res.ok) return res;
  // Re-check: another visitor may have stored suggestions while the AI was running.
  const { count } = await admin.from("competition_skill_suggestions").select("id", { count: "exact", head: true }).eq("competition_id", competitionId);
  if (!count) await storeSkillSuggestions(admin as never, competitionId, res.data, res.model);
  return res;
}

/**
 * Skills the AI thinks a competition needs, for competitions whose organizer did
 * not list any. These are the same suggestions admins review: still pending (not
 * yet approved), so they are shown to students labelled as AI suggestions and
 * never change the official requirements. When none exist yet and `competition`
 * is given, the competition is analysed once (counted to `generateFor`'s AI quota,
 * or to the site's admin account for signed-out visitors) and the result is
 * stored for every later visitor and for admin review.
 */
export async function getAiSuggestedSkills(competitionId: string, opts: { competition?: CompetitionForAi; generateFor?: string } = {}): Promise<AiSkill[]> {
  let admin;
  try { admin = createAdminClient(); } catch { return []; }
  const { byId } = await getCatalog();
  const read = async () => {
    const { data } = await admin.from("competition_skill_suggestions").select("skill_id,new_name_th,required_level,reason,status").eq("competition_id", competitionId);
    return data ?? [];
  };
  let rows = await read();
  // Analyse only if nobody (AI or admin) has looked at this competition's skills yet.
  if (!rows.length && opts.competition && aiConfigured()) {
    const actor = opts.generateFor ?? await systemActor(admin);
    if (actor) {
      const res = await analyseAndStore(admin, competitionId, opts.competition, actor, !opts.generateFor);
      if (res.ok) rows = await read();
    }
  }
  return rows
    .filter((r) => r.status === "pending" && ((r.skill_id != null && byId.has(r.skill_id)) || (r.skill_id == null && r.new_name_th)))
    .map((r, i) => ({ skillId: r.skill_id ?? -(i + 1), name: r.skill_id != null ? byId.get(r.skill_id)!.name_th : r.new_name_th!, required: r.required_level, reason: r.reason }))
    .sort((a, b) => b.required - a.required);
}

/**
 * Scheduled job: analyse published competitions that have no listed skills and
 * that the AI has never looked at, so their pages already show suggestions.
 */
export async function analyseMissingSkills(admin: AiDb, max: number, gapMs = 0) {
  const actor = await systemActor(admin);
  if (!actor || !aiConfigured()) return { analysed: 0, left: 0, restored: 0 };
  const [{ data: comps }, { data: reqs }, { data: sugg }] = await Promise.all([
    admin.from("competitions").select(COMP_AI_COLS).eq("is_published", true).order("deadline", { ascending: true, nullsFirst: false }),
    admin.from("competition_requirements").select("competition_id"),
    admin.from("competition_skill_suggestions").select("competition_id,status,skill_id,required_level"),
  ]);
  const done = new Set([...(reqs ?? []), ...(sugg ?? [])].map((r) => r.competition_id));
  // Repair: skills an admin approved but that are missing from the requirements (a competition
  // form opened before the approval and saved afterwards used to wipe them). Restore them.
  const hasReq = new Set((reqs ?? []).map((r) => r.competition_id));
  let restored = 0;
  for (const c of comps ?? []) {
    if (hasReq.has(c.id)) continue;
    const approved = new Map<number, number>();
    for (const r of sugg ?? []) if (r.competition_id === c.id && r.status === "approved" && r.skill_id != null) approved.set(r.skill_id, r.required_level);
    if (!approved.size) continue;
    const { error } = await admin.from("competition_requirements").upsert(
      [...approved].slice(0, 10).map(([skill_id, required_level]) => ({ competition_id: c.id, skill_id, required_level })),
      { onConflict: "competition_id,skill_id" });
    if (!error) restored++;
    else console.error("[skills repair]", c.id, error.message);
  }
  const todo = (comps ?? []).filter((c) => !done.has(c.id));
  let analysed = 0;
  for (const c of todo.slice(0, max)) {
    if (analysed > 0 && gapMs) await new Promise((r) => setTimeout(r, gapMs));
    const { id, ...competition } = c;
    const res = await analyseAndStore(admin, id, { ...competition, eligibility_levels: competition.eligibility_levels ?? [] } as CompetitionForAi, actor, true);
    if (!res.ok) { if (res.reason === "rate_limited") break; continue; }
    analysed++;
  }
  return { analysed, left: todo.length - analysed, restored };
}

/** Stored AI suggestions (pending, catalog skills only) for many competitions at once. Never calls the AI. */
export async function getAiSuggestedSkillsMany(competitionIds: string[]): Promise<Map<string, AiSkill[]>> {
  const out = new Map<string, AiSkill[]>();
  if (!competitionIds.length) return out;
  let admin;
  try { admin = createAdminClient(); } catch { return out; }
  const { byId } = await getCatalog();
  const { data } = await admin.from("competition_skill_suggestions").select("competition_id,skill_id,required_level,reason")
    .in("competition_id", competitionIds).eq("status", "pending").not("skill_id", "is", null);
  for (const r of data ?? []) {
    if (r.skill_id == null || !byId.has(r.skill_id)) continue;
    const list = out.get(r.competition_id) ?? [];
    list.push({ skillId: r.skill_id, name: byId.get(r.skill_id)!.name_th, required: r.required_level, reason: r.reason });
    out.set(r.competition_id, list);
  }
  for (const list of out.values()) list.sort((a, b) => b.required - a.required);
  return out;
}
