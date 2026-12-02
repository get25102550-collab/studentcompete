/**
 * Which new competitions, camps and recruiting teams to put in a student's
 * daily email. Deterministic and explainable: every match carries the reason
 * shown in the email ("ตรงกับความสนใจ: ...").
 */
import { categoryLabel } from "@/lib/options";
import { skillRelevance } from "@/lib/domain/interest-skills";

type Level = "high_school" | "university";

export type DigestProfile = {
  education_level: Level | null;
  academic_year: number | null;
  interests: string[];
  skills_to_develop: string[];
  career_interests: string[];
  competition_categories: string[];
};

export type DigestCompetition = {
  id: string; title: string; organizer: string; category: string; deadline: string | null;
  eligibility_levels: Level[]; min_year: number | null; max_year: number | null;
  /** skill ids from competition_requirements */
  skill_ids: number[];
};

export type DigestCamp = {
  id: string; title: string; organizer: string; category: string; deadline: string | null; starts_on: string | null;
  eligibility_levels: Level[]; min_year: number | null; max_year: number | null; fee: number | null;
};

export type DigestTeam = {
  id: string; name: string; owner_id: string; member_ids: string[];
  competition: { title: string; category: string; eligibility_levels: Level[]; min_year: number | null; max_year: number | null } | null;
  /** skill ids of the team's open positions */
  open_skill_ids: number[];
  open_positions: string[];
};

type Skill = { id: number; code: string; name_th: string; name_en: string };

/** Student interests → camp categories (camps use their own Thai category list). */
const CAMP_BY_INTEREST: Record<string, string[]> = {
  "เขียนโปรแกรม": ["คอมพิวเตอร์และ AI"],
  "พัฒนาเว็บและแอป": ["คอมพิวเตอร์และ AI"],
  "ปัญญาประดิษฐ์": ["คอมพิวเตอร์และ AI"],
  "วิทยาการข้อมูล": ["คอมพิวเตอร์และ AI", "คณิตศาสตร์"],
  "หุ่นยนต์": ["วิศวกรรมศาสตร์", "คอมพิวเตอร์และ AI"],
  "อิเล็กทรอนิกส์": ["วิศวกรรมศาสตร์"],
  "คณิตศาสตร์": ["คณิตศาสตร์"],
  "วิทยาศาสตร์": ["วิทยาศาสตร์"],
  "สิ่งแวดล้อม": ["สิ่งแวดล้อม", "วิทยาศาสตร์"],
  "สุขภาพและการแพทย์": ["แพทย์และสุขภาพ"],
  "ออกแบบ UX/UI": ["สถาปัตย์และการออกแบบ"],
  "ธุรกิจและสตาร์ทอัพ": ["ธุรกิจและเศรษฐศาสตร์"],
  "นวัตกรรมสังคม": ["สังคมศาสตร์และกฎหมาย"],
  "การนำเสนอ": ["ภาษาและมนุษยศาสตร์"],
  // careers
  "นักพัฒนาซอฟต์แวร์": ["คอมพิวเตอร์และ AI"],
  "นักวิทยาศาสตร์ข้อมูล": ["คอมพิวเตอร์และ AI"],
  "วิศวกร": ["วิศวกรรมศาสตร์"],
  "นักออกแบบ": ["สถาปัตย์และการออกแบบ"],
  "นักวิจัย": ["วิทยาศาสตร์"],
  "ผู้ประกอบการ": ["ธุรกิจและเศรษฐศาสตร์"],
  "แพทย์และสาธารณสุข": ["แพทย์และสุขภาพ"],
  "ครูและการศึกษา": ["ภาษาและมนุษยศาสตร์"],
  // competition categories
  "Data & AI": ["คอมพิวเตอร์และ AI"],
  Programming: ["คอมพิวเตอร์และ AI"],
  Robotics: ["วิศวกรรมศาสตร์"],
  Design: ["สถาปัตย์และการออกแบบ"],
  Business: ["ธุรกิจและเศรษฐศาสตร์"],
  Science: ["วิทยาศาสตร์"],
  Academic: ["คณิตศาสตร์", "วิทยาศาสตร์"],
  "Social Impact": ["สังคมศาสตร์และกฎหมาย", "สิ่งแวดล้อม"],
};

export function hasInterests(p: DigestProfile) {
  return p.interests.length + p.skills_to_develop.length + p.career_interests.length + p.competition_categories.length > 0;
}

export function eligible(p: DigestProfile, x: { eligibility_levels: Level[]; min_year: number | null; max_year: number | null }) {
  if (p.education_level && x.eligibility_levels.length && !x.eligibility_levels.includes(p.education_level)) return false;
  if (p.academic_year != null) {
    if (x.min_year != null && p.academic_year < x.min_year) return false;
    if (x.max_year != null && p.academic_year > x.max_year) return false;
  }
  return true;
}

/** Deadline today or later (or no deadline). `today` is YYYY-MM-DD in Bangkok time. */
export const stillOpen = (deadline: string | null, today: string) => !deadline || deadline >= today;

function relevantSkills(p: DigestProfile, skills: Skill[]) {
  return skillRelevance(p, skills);
}

export type Match<T> = { item: T; reason: string };

export function matchCompetitions(p: DigestProfile, comps: DigestCompetition[], skills: Skill[], today: string): Match<DigestCompetition>[] {
  if (!hasInterests(p)) return [];
  const rel = relevantSkills(p, skills);
  const out: Match<DigestCompetition>[] = [];
  for (const c of comps) {
    if (!stillOpen(c.deadline, today) || !eligible(p, c)) continue;
    if (p.competition_categories.includes(c.category)) { out.push({ item: c, reason: `หมวด${categoryLabel(c.category)}` }); continue; }
    const hit = c.skill_ids.map((id) => rel.get(id)).find(Boolean);
    if (hit) out.push({ item: c, reason: hit.because[0] });
  }
  return out;
}

export function matchCamps(p: DigestProfile, camps: DigestCamp[], today: string): Match<DigestCamp>[] {
  if (!hasInterests(p)) return [];
  const wanted = new Map<string, string>();
  for (const it of [...p.interests, ...p.career_interests, ...p.competition_categories]) {
    for (const cat of CAMP_BY_INTEREST[it] ?? []) if (!wanted.has(cat)) wanted.set(cat, it);
    // custom interests that are themselves a camp category
    if (!wanted.has(it)) wanted.set(it, it);
  }
  const out: Match<DigestCamp>[] = [];
  for (const c of camps) {
    if (!stillOpen(c.deadline, today) || !eligible(p, c)) continue;
    const why = wanted.get(c.category);
    if (why) out.push({ item: c, reason: why === c.category ? `หมวด${c.category}` : why });
  }
  return out;
}

export function matchTeams(userId: string, p: DigestProfile, teams: DigestTeam[], skills: Skill[]): Match<DigestTeam>[] {
  if (!hasInterests(p)) return [];
  const rel = relevantSkills(p, skills);
  const out: Match<DigestTeam>[] = [];
  for (const t of teams) {
    if (t.owner_id === userId || t.member_ids.includes(userId)) continue;
    if (t.competition && !eligible(p, t.competition)) continue;
    if (t.competition && p.competition_categories.includes(t.competition.category)) {
      out.push({ item: t, reason: `หมวด${categoryLabel(t.competition.category)}` });
      continue;
    }
    const hit = t.open_skill_ids.map((id) => rel.get(id)).find(Boolean);
    if (hit) out.push({ item: t, reason: hit.because[0] });
  }
  return out;
}

/**
 * Skills to suggest in the weekly reminder: the ones closest to the profile
 * that have no assessed result yet (or whose last result is old), best first.
 */
export function suggestSkills(p: DigestProfile, skills: Skill[], lastAssessed: Map<number, string>, now: Date, max = 3) {
  const rel = relevantSkills(p, skills);
  const staleBefore = now.getTime() - 90 * 86_400_000;
  return skills
    .filter((s) => rel.has(s.id))
    .filter((s) => { const at = lastAssessed.get(s.id); return !at || new Date(at).getTime() < staleBefore; })
    .sort((a, b) => rel.get(b.id)!.score - rel.get(a.id)!.score || a.id - b.id)
    .slice(0, max)
    .map((s) => ({ id: s.id, name: s.name_th, retake: lastAssessed.has(s.id), because: rel.get(s.id)!.because[0] }));
}

/** ISO week label, e.g. "2026-W49" (used so a retried run never sends twice in a week). */
export function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const week = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86_400_000 + 1) / 7);
  return `${y}-W${String(week).padStart(2, "0")}`;
}
