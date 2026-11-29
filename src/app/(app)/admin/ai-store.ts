import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { CleanSuggestions } from "@/lib/ai/competitions";

/**
 * Replace a competition's pending AI suggestions with a new set. Suggestions
 * that match a requirement already set at the same level are skipped.
 */
export async function storeSkillSuggestions(supabase: Awaited<ReturnType<typeof createClient>>, competitionId: string, s: CleanSuggestions | null, model: string | null) {
  if (!s) return { count: 0 };
  const { data: reqs } = await supabase.from("competition_requirements").select("skill_id,required_level").eq("competition_id", competitionId);
  const have = new Map((reqs ?? []).map((r) => [r.skill_id, r.required_level]));
  await supabase.from("competition_skill_suggestions").delete().eq("competition_id", competitionId).eq("status", "pending");
  const rows = [
    ...(s.skills ?? []).filter((x) => have.get(x.skill_id) !== x.required_level).map((x) => ({ competition_id: competitionId, skill_id: x.skill_id, required_level: x.required_level, reason: x.reason.slice(0, 600), model })),
    ...(s.newSkills ?? []).map((x) => ({ competition_id: competitionId, ...x, reason: x.reason.slice(0, 600), model })),
  ];
  if (!rows.length) return { count: 0 };
  const { error } = await supabase.from("competition_skill_suggestions").insert(rows);
  if (error) { console.error("[skill-suggestions]", error.message); return { count: 0, error: "บันทึกคำแนะนำจาก AI ไม่สำเร็จ" }; }
  return { count: rows.length };
}
