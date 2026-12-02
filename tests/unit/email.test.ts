import { describe, expect, it } from "vitest";
import { isoWeek, matchCamps, matchCompetitions, matchTeams, suggestSkills, type DigestCamp, type DigestCompetition, type DigestProfile, type DigestTeam } from "@/lib/email/matching";
import { announcementEmail, esc, invitationEmail, paragraphs } from "@/lib/email/templates";
import { sampleEmails } from "@/lib/email/samples";

const skills = [
  { id: 1, code: "python", name_th: "Python", name_en: "Python" },
  { id: 2, code: "data_analysis", name_th: "การวิเคราะห์ข้อมูล", name_en: "Data analysis" },
  { id: 3, code: "ux_design", name_th: "การออกแบบ UX/UI", name_en: "UX design" },
];
const profile = (o: Partial<DigestProfile> = {}): DigestProfile => ({
  education_level: "high_school", academic_year: 5, interests: [], skills_to_develop: [], career_interests: [], competition_categories: [], ...o,
});
const comp = (o: Partial<DigestCompetition> = {}): DigestCompetition => ({
  id: "c1", title: "Comp", organizer: "Org", category: "Data & AI", deadline: "2027-01-31", eligibility_levels: ["high_school", "university"], min_year: null, max_year: null, skill_ids: [], ...o,
});
const camp = (o: Partial<DigestCamp> = {}): DigestCamp => ({
  id: "k1", title: "Camp", organizer: "Uni", category: "คอมพิวเตอร์และ AI", deadline: "2027-01-31", starts_on: null, eligibility_levels: ["high_school"], min_year: null, max_year: null, fee: 0, ...o,
});
const today = "2026-12-02";

describe("digest matching", () => {
  it("matches a competition by category and explains why", () => {
    const m = matchCompetitions(profile({ competition_categories: ["Data & AI"] }), [comp()], skills, today);
    expect(m).toHaveLength(1);
    expect(m[0].reason).toContain("ข้อมูลและ AI");
  });
  it("matches a competition through a required skill linked to an interest", () => {
    const m = matchCompetitions(profile({ interests: ["เขียนโปรแกรม"] }), [comp({ category: "Innovation", skill_ids: [1] })], skills, today);
    expect(m.map((x) => x.reason)).toEqual(["เขียนโปรแกรม"]);
  });
  it("skips closed, ineligible and unrelated competitions, and profiles with no interests", () => {
    const p = profile({ competition_categories: ["Data & AI"] });
    expect(matchCompetitions(p, [comp({ deadline: "2026-12-01" })], skills, today)).toEqual([]);
    expect(matchCompetitions(p, [comp({ eligibility_levels: ["university"] })], skills, today)).toEqual([]);
    expect(matchCompetitions(p, [comp({ max_year: 4 })], skills, today)).toEqual([]);
    expect(matchCompetitions(p, [comp({ category: "Business" })], skills, today)).toEqual([]);
    expect(matchCompetitions(profile(), [comp()], skills, today)).toEqual([]);
  });
  it("maps interests to camp categories", () => {
    expect(matchCamps(profile({ interests: ["ปัญญาประดิษฐ์"] }), [camp()], today)[0].reason).toBe("ปัญญาประดิษฐ์");
    expect(matchCamps(profile({ interests: ["คณิตศาสตร์"] }), [camp()], today)).toEqual([]);
  });
  it("suggests recruiting teams but never the student's own team", () => {
    const team: DigestTeam = { id: "t1", name: "Team", owner_id: "owner", member_ids: ["m1"], competition: { title: "Comp", category: "Data & AI", eligibility_levels: ["high_school"], min_year: null, max_year: null }, open_skill_ids: [], open_positions: [] };
    const p = profile({ competition_categories: ["Data & AI"] });
    expect(matchTeams("someone", p, [team], skills)).toHaveLength(1);
    expect(matchTeams("owner", p, [team], skills)).toEqual([]);
    expect(matchTeams("m1", p, [team], skills)).toEqual([]);
    expect(matchTeams("someone", profile({ competition_categories: ["Business"] }), [{ ...team, competition: null, open_skill_ids: [2] }], skills)).toEqual([]);
    expect(matchTeams("someone", profile({ interests: ["วิทยาการข้อมูล"] }), [{ ...team, competition: null, open_skill_ids: [2] }], skills)).toHaveLength(1);
  });
});

describe("weekly reminder", () => {
  const now = new Date("2026-12-06T11:00:00Z");
  it("suggests related skills not assessed recently, best first", () => {
    const p = profile({ skills_to_develop: ["การวิเคราะห์ข้อมูล"], interests: ["ออกแบบ UX/UI"] });
    const s = suggestSkills(p, skills, new Map(), now);
    expect(s.map((x) => x.id)).toEqual([2, 3]);
    const recent = new Map([[2, "2026-11-20T00:00:00Z"]]);
    expect(suggestSkills(p, skills, recent, now).map((x) => x.id)).toEqual([3]);
    const old = new Map([[2, "2026-05-01T00:00:00Z"]]);
    expect(suggestSkills(p, skills, old, now)[0]).toMatchObject({ id: 2, retake: true });
  });
  it("labels ISO weeks", () => {
    expect(isoWeek(new Date("2026-12-06T11:00:00Z"))).toBe("2026-W49");
    expect(isoWeek(new Date("2027-01-01T00:00:00Z"))).toBe("2026-W53");
  });
});

describe("email templates", () => {
  const common = { name: "<b>มายด์</b>", siteUrl: "https://studentcompete.online", prefsUrl: "https://x/p", unsubscribeUrl: "https://x/u" };
  it("escapes user content", () => {
    expect(esc(`<script>"&'`)).toBe("&lt;script&gt;&quot;&amp;&#39;");
    const e = invitationEmail({ ...common, inviter: "<img src=x>", team: "T", competition: null, position: null, message: "<a href='evil'>hi</a>" });
    expect(e.html).not.toContain("<img src=x>");
    expect(e.html).not.toContain("<a href='evil'>");
    expect(e.html).toContain("&lt;b&gt;มายด์&lt;/b&gt;");
  });
  it("turns announcement text into paragraphs with safe links", () => {
    expect(paragraphs("a\n\nb https://studentcompete.online/camps")).toContain('<a href="https://studentcompete.online/camps"');
    expect(paragraphs("javascript:alert(1)")).not.toContain("<a");
  });
  it("every email has the preferences and unsubscribe links and a text version", () => {
    const a = announcementEmail({ ...common, subject: "S", body: "B" });
    expect(a.html).toContain("https://x/p");
    expect(a.html).toContain("https://x/u");
    expect(a.text).toContain("https://x/u");
    for (const m of Object.values(sampleEmails("https://studentcompete.online"))) {
      expect(m.subject.length).toBeGreaterThan(5);
      expect(m.html).toContain("เลิกรับอีเมลประเภทนี้");
      expect(m.text).toContain("เลิกรับอีเมลประเภทนี้");
    }
  });
});
