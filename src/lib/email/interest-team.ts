/**
 * "A team is recruiting for a competition that matches your interests."
 *
 * Pure planning (no I/O) so it can be unit tested: given the recruiting teams
 * and the students, decide who gets which teams. Students who saved the
 * competition are left out (they get the saved_team email instead), as are
 * members of the team, students who already have a team for that
 * competition, and anyone who has already been told about the team.
 */
import { categoryLabel } from "@/lib/options";
import { skillRelevance } from "@/lib/domain/interest-skills";
import { eligible, hasInterests, stillOpen, type DigestProfile } from "./matching";

type Level = "high_school" | "university";

export type InterestTeam = {
  id: string; name: string; owner_id: string; member_ids: string[]; capacity: number;
  description: string | null; requirements: string | null; created_at: string;
  open_positions: { title: string; skill_id: number | null }[];
  competition: {
    id: string; title: string; category: string; deadline: string | null;
    eligibility_levels: Level[]; min_year: number | null; max_year: number | null;
    /** skill ids from competition_requirements */
    skill_ids: number[];
  };
};

export type InterestStudent = DigestProfile & { id: string };
type Skill = { id: number; code: string; name_th: string; name_en: string };

export type InterestMatch = { team: InterestTeam; reason: string };

/** At most this many teams in one email (the rest are still visible on the site). */
export const INTEREST_TEAMS_PER_EMAIL = 5;
/** A student gets at most one of these emails in this many hours; later teams wait for the next run. */
export const INTEREST_TEAM_GAP_HOURS = 6;

/** Why this team fits this student, or null when it does not. */
export function interestReason(p: DigestProfile, t: InterestTeam, rel: Map<number, { because: string[] }>): string | null {
  if (!hasInterests(p) || !eligible(p, t.competition)) return null;
  if (p.competition_categories.includes(t.competition.category)) return `หมวด${categoryLabel(t.competition.category)}`;
  const ids = [...t.open_positions.map((x) => x.skill_id).filter((x): x is number => x != null), ...t.competition.skill_ids];
  const hit = ids.map((id) => rel.get(id)).find(Boolean);
  return hit ? hit.because[0] : null;
}

export function planInterestTeams(o: {
  teams: InterestTeam[];
  students: InterestStudent[];
  skills: Skill[];
  today: string;
  /** competition id → students who saved it */
  savers: Map<string, Set<string>>;
  /** competition id → students already on (or leading) any team for it */
  hasTeamFor: Map<string, Set<string>>;
  /** "userId:teamId" already told about (digest item or saved_team email) */
  told: Set<string>;
  /** students who got this email recently (throttle) */
  recent: Set<string>;
}): Map<string, InterestMatch[]> {
  const teams = o.teams
    .filter((t) => stillOpen(t.competition.deadline, o.today))
    .filter((t) => new Set([t.owner_id, ...t.member_ids]).size < t.capacity)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const plan = new Map<string, InterestMatch[]>();
  if (!teams.length) return plan;
  for (const s of o.students) {
    if (o.recent.has(s.id) || !hasInterests(s)) continue;
    const rel = skillRelevance(s, o.skills);
    const out: InterestMatch[] = [];
    for (const t of teams) {
      const c = t.competition.id;
      if (t.owner_id === s.id || t.member_ids.includes(s.id)) continue;
      if (o.savers.get(c)?.has(s.id) || o.hasTeamFor.get(c)?.has(s.id)) continue;
      if (o.told.has(`${s.id}:${t.id}`)) continue;
      const reason = interestReason(s, t, rel);
      if (!reason) continue;
      out.push({ team: t, reason });
      if (out.length >= INTEREST_TEAMS_PER_EMAIL) break;
    }
    if (out.length) plan.set(s.id, out);
  }
  return plan;
}
