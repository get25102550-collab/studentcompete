import "server-only";
import { createClient } from "@/lib/supabase/server";
import { toLevelState, type LevelState } from "@/lib/domain/levels";
import type { Person } from "@/lib/domain/matching";
import type { Profile } from "@/lib/auth";

/** Latest assessed levels for a set of users (only discoverable students + self are visible via the view). */
export async function levelsFor(userIds: string[]) {
  const out = new Map<string, Map<number, LevelState>>();
  if (!userIds.length) return out;
  const supabase = await createClient();
  const { data } = await supabase.from("directory_skill_levels").select("user_id,skill_id,level,status").in("user_id", userIds);
  for (const r of data ?? []) {
    if (!r.user_id || r.skill_id == null || !r.status) continue;
    if (!out.has(r.user_id)) out.set(r.user_id, new Map());
    out.get(r.user_id)!.set(r.skill_id, toLevelState({ status: r.status, level: r.level }));
  }
  return out;
}

export function toPerson(
  p: Pick<Profile, "id" | "interests" | "competition_categories" | "education_level" | "institution"> | { id: string | null; interests: string[] | null; competition_categories: string[] | null; education_level: Profile["education_level"] | null; institution?: string | null },
  levels: Map<number, LevelState> | undefined,
): Person {
  return { id: p.id ?? "", interests: p.interests ?? [], competition_categories: p.competition_categories ?? [], education_level: p.education_level ?? null, institution: p.institution ?? null, levels: levels ?? new Map() };
}

export async function skillNameMap() {
  const supabase = await createClient();
  const { data } = await supabase.from("skills").select("id,name_th");
  return new Map((data ?? []).map((s) => [s.id, s.name_th]));
}

/** Membership info for the current user in a team. */
export async function myRole(teamId: string, userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("team_members").select("role").eq("team_id", teamId).eq("user_id", userId).maybeSingle();
  return data?.role ?? null;
}

export const TEAM_TABS = [
  { href: "/teams", id: "find", label: "ค้นหาทีม" },
  { href: "/teams/teammates", id: "teammates", label: "หาเพื่อนร่วมทีม" },
  { href: "/teams/mine", id: "mine", label: "ทีมของฉัน" },
  { href: "/teams/invitations", id: "invitations", label: "คำเชิญและคำขอ" },
];
