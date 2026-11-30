import { levelName, numericLevel, type LevelState } from "./levels";

export type RecommendationType = "ready" | "growth" | "future";
export type CompetitionStatus = "open" | "closing-soon" | "closed" | "upcoming";

export type MatchProfile = {
  education_level: "high_school" | "university" | null;
  academic_year: number | null;
  competition_categories: string[];
  interests: string[];
  team_preference: "individual" | "team" | "either" | null;
};

export type MatchCompetition = {
  id: string;
  title: string;
  category: string;
  deadline: string | null;
  eligibility_levels: ("high_school" | "university")[];
  min_year: number | null;
  max_year: number | null;
  format: "individual" | "team" | "either";
  requirements: { skill_id: number; required_level: number; skill_name: string }[];
};

export type ReadinessRow = { skillId: number; name: string; current: LevelState; required: number; gap: number | null };

export type CompetitionMatch = {
  status: CompetitionStatus;
  eligible: boolean;
  eligibilityIssues: string[];
  recommendation: RecommendationType | null;
  readiness: ReadinessRow[];
  interestMatch: boolean;
  score: number;
  reasons: string[];
};

const DAY = 86_400_000;

export function competitionStatus(deadline: string | null, today = new Date()): CompetitionStatus {
  if (!deadline) return "open";
  const d = new Date(deadline + "T23:59:59");
  const diff = d.getTime() - today.getTime();
  if (diff < 0) return "closed";
  if (diff <= 14 * DAY) return "closing-soon";
  return "open";
}

const EDU_TH = { high_school: "นักเรียนมัธยม", university: "นักศึกษามหาวิทยาลัย" } as const;

export function checkEligibility(p: MatchProfile, c: MatchCompetition, today = new Date()): string[] {
  const issues: string[] = [];
  if (competitionStatus(c.deadline, today) === "closed") issues.push("ปิดรับสมัครแล้ว");
  if (!p.education_level) {
    issues.push("ยังไม่ได้ระบุระดับการศึกษาในโปรไฟล์");
  } else if (c.eligibility_levels.length && !c.eligibility_levels.includes(p.education_level)) {
    issues.push(`เปิดรับเฉพาะ${c.eligibility_levels.map((e) => EDU_TH[e]).join(" และ ")}`);
  }
  if (p.academic_year != null) {
    if (c.min_year != null && p.academic_year < c.min_year) issues.push(`ต้องอยู่ชั้นปี/ระดับชั้นที่ ${c.min_year} ขึ้นไป`);
    if (c.max_year != null && p.academic_year > c.max_year) issues.push(`รับถึงชั้นปี/ระดับชั้นที่ ${c.max_year}`);
  }
  return issues;
}

export function matchCompetition(
  p: MatchProfile,
  c: MatchCompetition,
  levels: Map<number, LevelState>,
  opts: { similarity?: number; today?: Date } = {},
): CompetitionMatch {
  const status = competitionStatus(c.deadline, opts.today);
  const eligibilityIssues = checkEligibility(p, c, opts.today);
  const eligible = eligibilityIssues.length === 0;

  const readiness: ReadinessRow[] = c.requirements.map((r) => {
    const current = levels.get(r.skill_id) ?? "none";
    const gap = typeof current === "number" ? Math.max(0, r.required_level - current) : null;
    return { skillId: r.skill_id, name: r.skill_name, current, required: r.required_level, gap };
  });
  const unknown = readiness.filter((r) => r.gap == null);
  const known = readiness.filter((r) => r.gap != null);
  const gapTotal = known.reduce((s, r) => s + (r.gap ?? 0), 0);
  const maxGap = known.reduce((m, r) => Math.max(m, r.gap ?? 0), 0);
  const interestMatch = p.competition_categories.includes(c.category);

  let recommendation: RecommendationType | null = null;
  if (eligible) {
    if (readiness.length === 0) recommendation = "growth";
    else if (unknown.length === 0 && gapTotal === 0) recommendation = "ready";
    else if (maxGap <= 1 && gapTotal <= 2 && unknown.length < readiness.length) recommendation = "growth";
    else recommendation = "future";
  }

  const reasons: string[] = [];
  const met = known.filter((r) => r.gap === 0);
  if (met.length) reasons.push(`ทักษะที่ถึงเกณฑ์แล้ว: ${met.map((r) => `${r.name} (${levelName(r.current)})`).join(", ")}`);
  const short = known.filter((r) => (r.gap ?? 0) > 0);
  if (short.length) reasons.push(`ทักษะที่ควรพัฒนา: ${short.map((r) => `${r.name} อีก ${r.gap} ระดับ`).join(", ")}`);
  if (unknown.length) reasons.push(`ยังไม่มีผลประเมิน: ${unknown.map((r) => r.name).join(", ")} ทำแบบประเมินเพื่อให้คำแนะนำแม่นยำขึ้น`);
  if (readiness.length === 0) reasons.push("ผู้จัดไม่ได้ระบุทักษะที่ต้องการ ประเมินความพร้อมจากความสนใจเท่านั้น");
  if (interestMatch) reasons.push(`ตรงกับหมวดที่คุณสนใจ (${c.category})`);
  if (c.format === "team" && p.team_preference === "individual") reasons.push("การแข่งขันนี้แข่งเป็นทีม แต่คุณระบุว่าชอบแข่งเดี่ยว");
  if (c.format === "individual" && p.team_preference === "team") reasons.push("การแข่งขันนี้แข่งเดี่ยว แต่คุณระบุว่าชอบแข่งเป็นทีม");

  const catScore = recommendation === "ready" ? 300 : recommendation === "growth" ? 200 : recommendation === "future" ? 100 : 0;
  const daysLeft = c.deadline ? (new Date(c.deadline).getTime() - (opts.today ?? new Date()).getTime()) / DAY : 90;
  const urgency = daysLeft > 0 ? Math.max(0, 10 - daysLeft / 10) : 0;
  const score = catScore + (interestMatch ? 40 : 0) + urgency + (opts.similarity ?? 0) * 30 - gapTotal * 5;

  return { status, eligible, eligibilityIssues, recommendation, readiness, interestMatch, score, reasons };
}

// ---------------------------------------------------------------------------
// Teammates & teams
// ---------------------------------------------------------------------------
export type Person = {
  id: string;
  interests: string[];
  competition_categories: string[];
  education_level: "high_school" | "university" | null;
  /** School or university name, picked from the shared list so equal names mean the same place. */
  institution?: string | null;
  levels: Map<number, LevelState>;
};

const sameInstitution = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.replace(/\s+/g, "").toLowerCase() === b.replace(/\s+/g, "").toLowerCase();

function jaccard(a: string[], b: string[]) {
  const A = new Set(a.map((s) => s.toLowerCase())), B = new Set(b.map((s) => s.toLowerCase()));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((x) => B.has(x) && inter++);
  return inter / (A.size + B.size - inter);
}

export function matchTeammate(me: Person, other: Person, skillNames: Map<number, string>) {
  const complements: string[] = [];
  other.levels.forEach((lvl, skill) => {
    const theirs = numericLevel(lvl);
    const mine = numericLevel(me.levels.get(skill) ?? "none");
    if (theirs >= 2 && theirs > mine) complements.push(`${skillNames.get(skill) ?? "ทักษะ"} (${levelName(lvl)})`);
  });
  const sharedInterests = me.interests.filter((i) => other.interests.map((x) => x.toLowerCase()).includes(i.toLowerCase()));
  const sharedCats = me.competition_categories.filter((c) => other.competition_categories.includes(c));
  const score = complements.length * 15 + jaccard(me.interests, other.interests) * 40 + sharedCats.length * 8
    + (me.education_level && me.education_level === other.education_level ? 5 : 0)
    + (sameInstitution(me.institution, other.institution) ? 12 : 0);
  const reasons: string[] = [];
  if (sameInstitution(me.institution, other.institution)) reasons.push(`อยู่${other.institution}เหมือนคุณ`);
  if (complements.length) reasons.push(`มีทักษะที่เสริมคุณ: ${complements.slice(0, 3).join(", ")}`);
  if (sharedInterests.length) reasons.push(`สนใจเรื่องเดียวกัน: ${sharedInterests.slice(0, 3).join(", ")}`);
  if (sharedCats.length) reasons.push(`สนใจการแข่งขันหมวด ${sharedCats.slice(0, 2).join(", ")}`);
  if (!reasons.length) reasons.push("ยังมีข้อมูลร่วมกันน้อย ดูโปรไฟล์เพื่อพิจารณาเพิ่มเติม");
  return { score, reasons };
}

export type TeamForMatch = {
  id: string;
  memberCount: number;
  capacity: number;
  competitionCategory: string | null;
  positions: { id: string; title: string; skill_id: number | null; min_level: number | null; is_open: boolean }[];
};

export function matchTeam(me: Person, t: TeamForMatch, skillNames: Map<number, string>) {
  const reasons: string[] = [];
  let score = 0;
  const open = t.positions.filter((p) => p.is_open);
  const fits = open.filter((p) => p.skill_id != null && numericLevel(me.levels.get(p.skill_id) ?? "none") >= (p.min_level ?? 1));
  const near = open.filter((p) => p.skill_id != null && !fits.includes(p) && numericLevel(me.levels.get(p.skill_id) ?? "none") > 0);
  if (fits.length) { score += 50; reasons.push(`ระดับทักษะของคุณตรงกับตำแหน่ง ${fits.map((p) => p.title).join(", ")}`); }
  if (near.length) { score += 15; reasons.push(`ใกล้เกณฑ์ตำแหน่ง ${near.map((p) => `${p.title} (${skillNames.get(p.skill_id!) ?? ""})`).join(", ")}`); }
  if (t.competitionCategory && me.competition_categories.includes(t.competitionCategory)) { score += 20; reasons.push(`แข่งในหมวดที่คุณสนใจ (${t.competitionCategory})`); }
  const left = t.capacity - t.memberCount;
  if (left <= 0) { score -= 100; reasons.push("ทีมเต็มแล้ว"); }
  else if (open.length) score += 5;
  if (!reasons.length) reasons.push("ทีมกำลังรับสมาชิก แต่ยังไม่มีข้อมูลทักษะที่ตรงกัน");
  return { score, reasons, fitPositionIds: fits.map((p) => p.id) };
}
