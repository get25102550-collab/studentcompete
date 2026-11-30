import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiConfigured } from "@/lib/ai/gemini";
import { analyzeCompetitionSkills, type CompetitionForAi } from "@/lib/ai/competitions";
import { getCatalog } from "@/lib/data/skills";
import { storeSkillSuggestions } from "@/app/(app)/admin/ai-store";

export type AiSkill = { skillId: number; name: string; required: number; reason: string };

/**
 * Skills the AI thinks a competition needs, for competitions whose organizer did
 * not list any. These are the same suggestions admins review: still pending (not
 * yet approved), so they are shown to students labelled as AI suggestions and
 * never change the official requirements. When none exist yet and `generateFor`
 * is given, the competition is analysed once (counted to that user's AI quota)
 * and the result is stored for every later visitor and for admin review.
 */
export async function getAiSuggestedSkills(competitionId: string, opts: { competition?: CompetitionForAi; generateFor?: string } = {}): Promise<AiSkill[]> {
  let admin;
  try { admin = createAdminClient(); } catch { return []; }
  const { byId, domains } = await getCatalog();
  const read = async () => {
    const { data } = await admin.from("competition_skill_suggestions").select("skill_id,required_level,reason,status").eq("competition_id", competitionId);
    return data ?? [];
  };
  let rows = await read();
  // Analyse only if nobody (AI or admin) has looked at this competition's skills yet.
  if (!rows.length && opts.generateFor && opts.competition && aiConfigured()) {
    const res = await analyzeCompetitionSkills(opts.generateFor, opts.competition, domains);
    if (res.ok) {
      // Re-check: another visitor may have stored suggestions while the AI was running.
      if (!(await read()).length) await storeSkillSuggestions(admin as never, competitionId, res.data, res.model);
      rows = await read();
    }
  }
  return rows
    .filter((r) => r.status === "pending" && r.skill_id != null && byId.has(r.skill_id))
    .map((r) => ({ skillId: r.skill_id!, name: byId.get(r.skill_id!)!.name_th, required: r.required_level, reason: r.reason }))
    .sort((a, b) => b.required - a.required);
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
