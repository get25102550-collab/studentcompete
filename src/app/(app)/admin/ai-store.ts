import "server-only";
import { createClient as createServerClient, type createClient } from "@/lib/supabase/server";
import type { CleanSuggestions } from "@/lib/ai/competitions";
import { checkDuplicates } from "@/lib/catalog/similarity";
import { friendlyDbError } from "@/lib/action";

type Client = Awaited<ReturnType<typeof createClient>>;


/**
 * Add an approved skill to the catalog (or reuse one with the same name).
 * New skills are confirmed with evidence until an assessment is written.
 */
export async function createCatalogSkill(supabase: Client, s: { domain_id: number; name_th: string; name_en: string; description_th: string | null }):
  Promise<{ id: number } | { error: string }> {
  const [{ data: sameEn }, { data: sameTh }] = await Promise.all([
    supabase.from("skills").select("id").ilike("name_en", s.name_en.replace(/[\\%_]/g, (c) => "\\" + c)).limit(1),
    supabase.from("skills").select("id").eq("name_th", s.name_th).limit(1),
  ]);
  const same = [...(sameEn ?? []), ...(sameTh ?? [])];
  if (same.length) return { id: same[0].id };
  const d = s.domain_id;
  const { data: last } = await supabase.from("skills").select("id").eq("domain_id", d).order("id", { ascending: false }).limit(1);
  const next = (last?.[0]?.id ?? d * 100) + 1;
  if (next >= d * 100 + 100) return { error: "หมวดทักษะนี้เต็มแล้ว" };
  const slug = s.name_en.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "skill";
  const { error } = await supabase.from("skills").insert({
    id: next, domain_id: d, code: `${slug}_${next}`, name_th: s.name_th, name_en: s.name_en,
    description_th: s.description_th, methods: ["evidence"], sort: 100 + (next % 100),
  });
  if (error) return { error: friendlyDbError(error) };
  return { id: next };
}

/**
 * Replace a competition's pending AI suggestions with a new set. Suggestions
 * that match a requirement already set at the same level are skipped.
 */
export async function storeSkillSuggestions(supabase: Client, competitionId: string, s: CleanSuggestions | null, model: string | null) {
  if (!s) return { count: 0 };
  const { data: reqs } = await supabase.from("competition_requirements").select("skill_id,required_level").eq("competition_id", competitionId);
  const have = new Map((reqs ?? []).map((r) => [r.skill_id, r.required_level]));
  await supabase.from("competition_skill_suggestions").delete().eq("competition_id", competitionId).eq("status", "pending");
  const rows = [
    ...(s.skills ?? []).filter((x) => have.get(x.skill_id) !== x.required_level).map((x) => ({ competition_id: competitionId, skill_id: x.skill_id, required_level: x.required_level, reason: x.reason.slice(0, 600), model })),
    ...(await flagNewSkills(supabase, s.newSkills ?? [])).map((x) => ({ competition_id: competitionId, ...x, reason: x.reason.slice(0, 600), model })),
  ];
  if (!rows.length) return { count: 0 };
  let { error } = await supabase.from("competition_skill_suggestions").insert(rows);
  // Before migration 20261129000008 the duplicate-check columns do not exist yet.
  if (error && /similar/.test(error.message)) {
    const legacy = rows.map((r) => { const { similar_to, similarity, ...rest } = r as typeof r & { similar_to?: unknown; similarity?: unknown }; void similar_to; void similarity; return rest; });
    ({ error } = await supabase.from("competition_skill_suggestions").insert(legacy));
  }
  if (error) { console.error("[skill-suggestions]", error.message); return { count: 0, error: "บันทึกคำแนะนำจาก AI ไม่สำเร็จ" }; }
  return { count: rows.length };
}

/** Duplicate check for proposed new skills: drop exact matches, flag similar ones. */
async function flagNewSkills(supabase: Client, list: CleanSuggestions["newSkills"]) {
  if (!list.length) return [];
  const { data: skills } = await supabase.from("skills").select("name_th,name_en");
  const existing = (skills ?? []).map((k) => ({ label: k.name_th, names: [k.name_th, k.name_en] }));
  const dup = await checkDuplicates(list.map((x) => ({ names: [x.new_name_th, x.new_name_en] })), existing);
  return list.flatMap((x, i) => (dup[i].exact ? [] : [{ ...x, similar_to: dup[i].similarTo, similarity: dup[i].similarTo ? Math.round(dup[i].similarity * 100) / 100 : null }]));
}

const COMP_AI_COLS = "id,title,organizer,category,description,eligibility_levels,eligibility_note,format,team_size_min,team_size_max";

/** Published competitions that have no required skills and that the AI has never analysed. */
export async function competitionsMissingSkills() {
  const supabase = await createServerClient();
  const [{ data: comps }, { data: reqs }, { data: sugg }] = await Promise.all([
    supabase.from("competitions").select(COMP_AI_COLS).eq("is_published", true).order("deadline", { ascending: true, nullsFirst: false }),
    supabase.from("competition_requirements").select("competition_id"),
    supabase.from("competition_skill_suggestions").select("competition_id"),
  ]);
  const done = new Set([...(reqs ?? []), ...(sugg ?? [])].map((r) => r.competition_id));
  return (comps ?? []).filter((c) => !done.has(c.id));
}

