import { describe, expect, it } from "vitest";
import { checkEligibility, competitionStatus, matchCompetition, matchTeam, matchTeammate, type MatchCompetition, type MatchProfile, type Person } from "@/lib/domain/matching";
import type { LevelState } from "@/lib/domain/levels";

const today = new Date("2026-11-29T10:00:00+07:00");
const profile: MatchProfile = { education_level: "university", academic_year: 2, competition_categories: ["Data & AI"], interests: ["data"], team_preference: "team" };
const comp = (over: Partial<MatchCompetition> = {}): MatchCompetition => ({
  id: "c1", title: "T", category: "Data & AI", deadline: "2027-02-15", eligibility_levels: ["university"], min_year: null, max_year: null, format: "team",
  requirements: [{ skill_id: 101, required_level: 3, skill_name: "Python" }, { skill_id: 201, required_level: 3, skill_name: "Data" }], ...over,
});
const lv = (o: Record<number, LevelState>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));

describe("competitionStatus", () => {
  it("open / closing-soon / closed", () => {
    expect(competitionStatus("2027-03-01", today)).toBe("open");
    expect(competitionStatus("2026-12-05", today)).toBe("closing-soon");
    expect(competitionStatus("2026-11-01", today)).toBe("closed");
    expect(competitionStatus(null, today)).toBe("open");
  });
});

describe("eligibility", () => {
  it("rejects wrong education level and year range", () => {
    expect(checkEligibility({ ...profile, education_level: "high_school" }, comp(), today)).toHaveLength(1);
    expect(checkEligibility(profile, comp({ min_year: 3 }), today)[0]).toContain("3");
  });
  it("ineligible students get no recommendation", () => {
    expect(matchCompetition({ ...profile, education_level: "high_school" }, comp(), lv({ 101: 3, 201: 3 }), { today }).recommendation).toBeNull();
  });
});

describe("readiness categories", () => {
  it("all requirements met → ready", () => {
    expect(matchCompetition(profile, comp(), lv({ 101: 3, 201: 4 }), { today }).recommendation).toBe("ready");
  });
  it("small gap → growth", () => {
    expect(matchCompetition(profile, comp(), lv({ 101: 3, 201: 2 }), { today }).recommendation).toBe("growth");
  });
  it("large gap → future", () => {
    expect(matchCompetition(profile, comp(), lv({ 101: 1, 201: 1 }), { today }).recommendation).toBe("future");
  });
  it("nothing assessed is never 'ready'", () => {
    const m = matchCompetition(profile, comp(), new Map(), { today });
    expect(m.recommendation).toBe("future");
    expect(m.reasons.join(" ")).toContain("ยังไม่มีผลประเมิน");
  });
  it("insufficient evidence counts as unknown, not as a level", () => {
    const m = matchCompetition(profile, comp(), lv({ 101: 3, 201: "insufficient" }), { today });
    expect(m.recommendation).not.toBe("ready");
    expect(m.readiness.find((r) => r.skillId === 201)?.gap).toBeNull();
  });
  it("every recommendation has reasons", () => {
    expect(matchCompetition(profile, comp(), lv({ 101: 3, 201: 3 }), { today }).reasons.length).toBeGreaterThan(0);
  });
});

describe("team matching", () => {
  const names = new Map([[101, "Python"], [401, "UX"]]);
  const me: Person = { id: "a", interests: ["data", "design"], competition_categories: ["Data & AI"], education_level: "university", levels: lv({ 101: 3 }) };
  it("prefers teammates whose skills complement mine", () => {
    const comp1 = matchTeammate(me, { ...me, id: "b", levels: lv({ 401: 3 }) }, names);
    const same = matchTeammate(me, { ...me, id: "c", levels: lv({ 101: 2 }) }, names);
    expect(comp1.score).toBeGreaterThan(same.score);
    expect(comp1.reasons[0]).toContain("UX");
  });
  it("teams with a position I meet score higher; full teams are pushed down", () => {
    const pos = [{ id: "p", title: "Dev", skill_id: 101, min_level: 3, is_open: true }];
    const fit = matchTeam(me, { id: "t", memberCount: 2, capacity: 4, competitionCategory: "Data & AI", positions: pos }, names);
    const full = matchTeam(me, { id: "t2", memberCount: 4, capacity: 4, competitionCategory: "Data & AI", positions: pos }, names);
    expect(fit.fitPositionIds).toEqual(["p"]);
    expect(fit.score).toBeGreaterThan(full.score);
  });
});
