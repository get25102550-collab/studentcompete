import { describe, expect, it } from "vitest";
import { planInterestTeams, INTEREST_TEAMS_PER_EMAIL, type InterestStudent, type InterestTeam } from "@/lib/email/interest-team";
import { interestTeamEmail } from "@/lib/email/templates";

const today = "2026-12-08";
const skills = [{ id: 1, code: "data_analysis", name_th: "การวิเคราะห์ข้อมูล", name_en: "Data analysis" }];
const team = (o: Partial<InterestTeam> & { id: string }, comp: Partial<InterestTeam["competition"]> = {}): InterestTeam => ({
  name: `Team ${o.id}`, owner_id: "leader", member_ids: [], capacity: 4, description: null, requirements: null,
  created_at: "2026-12-07T10:00:00Z", open_positions: [],
  ...o,
  competition: { id: "c1", title: "Data Cup", category: "Data & AI", deadline: "2027-01-31", eligibility_levels: [], min_year: null, max_year: null, skill_ids: [], ...comp },
});
const student = (id: string, o: Partial<InterestStudent> = {}): InterestStudent => ({
  id, education_level: "high_school", academic_year: 5, interests: [], skills_to_develop: [], career_interests: [], competition_categories: ["Data & AI"], ...o,
});
const plan = (o: Partial<Parameters<typeof planInterestTeams>[0]> = {}) => planInterestTeams({
  teams: [team({ id: "t1" })], students: [student("s1")], skills, today,
  savers: new Map(), hasTeamFor: new Map(), told: new Set(), recent: new Set(), ...o,
});

describe("interest team email planner", () => {
  it("tells a student whose competition category matches", () => {
    const p = plan();
    expect(p.get("s1")?.map((m) => m.team.id)).toEqual(["t1"]);
    expect(p.get("s1")?.[0].reason).toContain("หมวด");
  });
  it("skips students with no matching interest", () => {
    expect(plan({ students: [student("s1", { competition_categories: ["Design"] })] }).size).toBe(0);
  });
  it("skips the leader, members, savers, students with a team, already told, and recently emailed", () => {
    const one = (o: Partial<Parameters<typeof planInterestTeams>[0]>) => plan(o).size;
    expect(one({ teams: [team({ id: "t1", owner_id: "s1" })] })).toBe(0);
    expect(one({ teams: [team({ id: "t1", member_ids: ["s1"] })] })).toBe(0);
    expect(one({ savers: new Map([["c1", new Set(["s1"])]]) })).toBe(0);
    expect(one({ hasTeamFor: new Map([["c1", new Set(["s1"])]]) })).toBe(0);
    expect(one({ told: new Set(["s1:t1"]) })).toBe(0);
    expect(one({ recent: new Set(["s1"]) })).toBe(0);
  });
  it("skips full teams, closed competitions and ineligible students", () => {
    expect(plan({ teams: [team({ id: "t1", capacity: 2, member_ids: ["m"] })] }).size).toBe(0);
    expect(plan({ teams: [team({ id: "t1" }, { deadline: "2026-12-01" })] }).size).toBe(0);
    expect(plan({ teams: [team({ id: "t1" }, { eligibility_levels: ["university"] })] }).size).toBe(0);
  });
  it("matches through the competition's or positions' skills", () => {
    const s = student("s1", { competition_categories: [], skills_to_develop: ["การวิเคราะห์ข้อมูล"] });
    expect(plan({ students: [s], teams: [team({ id: "t1" }, { category: "Science", skill_ids: [1] })] }).size).toBe(1);
    expect(plan({ students: [s], teams: [team({ id: "t1", open_positions: [{ title: "Analyst", skill_id: 1 }] }, { category: "Science" })] }).size).toBe(1);
    expect(plan({ students: [s], teams: [team({ id: "t1" }, { category: "Science" })] }).size).toBe(0);
  });
  it("puts several teams in one email, newest first, capped", () => {
    const teams = Array.from({ length: 8 }, (_, i) => team({ id: `t${i}`, created_at: `2026-12-0${i + 1}T00:00:00Z` }, { id: `c${i}` }));
    const got = plan({ teams }).get("s1")!;
    expect(got).toHaveLength(INTEREST_TEAMS_PER_EMAIL);
    expect(got[0].team.id).toBe("t7");
  });
});

describe("interest team email", () => {
  const c = { name: "มายด์", siteUrl: "https://x.test", prefsUrl: "https://x.test/p", unsubscribeUrl: "https://x.test/u" };
  const item = { teamId: "t1", team: "Pine <Data>", competition: "Data Cup", deadline: "2027-01-31", reason: "หมวดข้อมูลและ AI", requirements: "ม.5", positions: ["Analyst"], members: 1, capacity: 4 };
  it("names the competition for one team and escapes values", () => {
    const r = interestTeamEmail({ ...c, items: [item] });
    expect(r.subject).toContain("Data Cup");
    expect(r.html).toContain("Pine &lt;Data&gt;");
    expect(r.html).toContain("https://x.test/teams/t1");
    expect(r.text).toContain("https://x.test/u");
  });
  it("counts teams when there are several", () => {
    expect(interestTeamEmail({ ...c, items: [item, { ...item, teamId: "t2" }] }).subject).toContain("2 ทีม");
  });
});
