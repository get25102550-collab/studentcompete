"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOnboardedUser } from "@/lib/auth";
import { str } from "@/lib/validation";
import { getCompetition, profileForMatch, toMatchInput } from "@/lib/data/competitions";
import { getMyLevelMap } from "@/lib/data/skills";
import { matchCompetition } from "@/lib/domain/matching";
import { levelName } from "@/lib/domain/levels";
import { explainMatch } from "@/lib/ai/features";
import { AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import type { ActionState } from "@/lib/action";

export async function toggleBookmark(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const id = str(fd, "competition_id");
  const supabase = await createClient();
  if (str(fd, "saved") === "1") await supabase.from("competition_bookmarks").delete().eq("user_id", user.id).eq("competition_id", id);
  else await supabase.from("competition_bookmarks").insert({ user_id: user.id, competition_id: id });
  revalidatePath(`/competitions/${id}`);
  revalidatePath("/competitions");
}

export async function explainCompetitionMatch(competitionId: string): Promise<ActionState> {
  const { user, profile } = await requireOnboardedUser();
  const c = await getCompetition(competitionId);
  if (!c) return { error: "ไม่พบการแข่งขัน" };
  const [input] = await toMatchInput([c]);
  const levels = await getMyLevelMap(user.id);
  const m = matchCompetition(profileForMatch(profile), input, levels);
  const res = await explainMatch(user.id, c.id, {
    competition: { title: c.title, organizer: c.organizer, category: c.category, description: c.description, format: c.format, deadline: c.deadline },
    category_decided_by_system: m.recommendation, eligibility_issues: m.eligibilityIssues,
    readiness: m.readiness.map((r) => ({ skill: r.name, current: levelName(r.current), required: levelName(r.required as 1) })),
    student: { education_level: profile.education_level, interests: profile.interests, competition_categories: profile.competition_categories, team_preference: profile.team_preference },
  });
  if (!res.ok) return { error: AI_FAILURE_TEXT[res.reason] };
  revalidatePath(`/competitions/${competitionId}`);
  return { ok: true };
}
