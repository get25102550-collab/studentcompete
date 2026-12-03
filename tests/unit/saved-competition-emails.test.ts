import { describe, expect, it } from "vitest";
import { daysUntil, planReminders, qualificationsFor, type Bookmark, type SavedCompetition } from "@/lib/email/saved";
import { savedTeamEmail, teamReminderEmail } from "@/lib/email/templates";
import { sampleEmails } from "@/lib/email/samples";
import type { LevelState } from "@/lib/domain/levels";

const today = "2026-12-03";
const savedBefore = "2026-12-02T14:00:00Z";
const comps = new Map<string, SavedCompetition>([
  ["far", { id: "far", title: "Far away", deadline: "2027-02-01" }],
  ["soon", { id: "soon", title: "Closing soon", deadline: "2026-12-08" }],
  ["past", { id: "past", title: "Closed", deadline: "2026-11-30" }],
  ["open", { id: "open", title: "No deadline", deadline: null }],
]);
const bm = (competition_id: string, user_id = "u1", created_at = "2026-12-01T00:00:00Z"): Bookmark => ({ user_id, competition_id, created_at });
const plan = (o: Partial<Parameters<typeof planReminders>[0]> = {}) => planReminders({
  bookmarks: [], competitions: comps, inTeam: new Set(), recentlySent: new Set(), openTeams: new Map(), today, savedBefore, ...o,
});

describe("saved competition reminders", () => {
  it("counts whole days to the deadline", () => {
    expect(daysUntil("2026-12-10", today)).toBe(7);
    expect(daysUntil(today, today)).toBe(0);
  });

  it("invites a student about every open saved competition with no team, closest deadline first", () => {
    const p = plan({ bookmarks: [bm("open"), bm("far"), bm("soon")], openTeams: new Map([["far", 2]]) });
    const items = p.get("u1")!;
    expect(items.map((i) => i.id)).toEqual(["soon", "far", "open"]);
    expect(items[0]).toMatchObject({ final: true });
    expect(items[1]).toMatchObject({ final: false, openTeams: 2 });
  });

  it("skips closed competitions and students already in a team", () => {
    const p = plan({ bookmarks: [bm("past"), bm("far")], inTeam: new Set(["u1:far"]) });
    expect(p.size).toBe(0);
  });

  it("waits for the interval: nothing for a student emailed in the last 10 days", () => {
    const p = plan({ bookmarks: [bm("far"), bm("open", "u2")], recentlySent: new Set(["u1"]) });
    expect([...p.keys()]).toEqual(["u2"]);
  });

  it("keeps inviting on later runs while the student still has no team", () => {
    // no "already sent" memory per competition: the same competition comes back after the interval
    expect(plan({ bookmarks: [bm("far")] }).get("u1")!.map((i) => i.id)).toEqual(["far"]);
  });

  it("leaves a just-saved competition for the next run", () => {
    expect(plan({ bookmarks: [bm("far", "u1", "2026-12-03T01:00:00Z")] }).size).toBe(0);
  });
});


describe("team qualifications", () => {
  const names = new Map([[1, "Python"], [2, "การออกแบบ UX/UI"]]);
  const levels = new Map<number, LevelState>([[1, 3], [2, "insufficient"]]);
  it("compares each open position with the student's assessed level", () => {
    const q = qualificationsFor([
      { title: "Dev", skill_id: 1, min_level: 2, description: null },
      { title: "Designer", skill_id: 2, min_level: 3, description: "Figma" },
      { title: "Anyone", skill_id: null, min_level: null, description: "ว่างวันเสาร์" },
    ], names, levels);
    expect(q[0]).toMatchObject({ skill: "Python ระดับพื้นฐานขึ้นไป", fits: true, yours: "ปานกลาง" });
    expect(q[1]).toMatchObject({ fits: false, yours: "หลักฐานไม่เพียงพอ", description: "Figma" });
    expect(q[2]).toMatchObject({ skill: null, fits: null });
  });
});

describe("saved competition emails", () => {
  const c = { name: "มายด์", siteUrl: "https://x.test", prefsUrl: "https://x.test/p", unsubscribeUrl: "https://x.test/u" };
  const team = { ...c, teamId: "t1", team: "Pine <b>", leader: "ภูมิ", competition: "Data Challenge", description: null, members: 1, capacity: 4 };

  it("shows the leader's qualifications and escapes user text", () => {
    const r = savedTeamEmail({ ...team, requirements: "ม.5 ขึ้นไป <script>", positions: [{ title: "Dev", skill: "Python ระดับพื้นฐานขึ้นไป", description: null, fits: true, yours: "ปานกลาง" }] });
    expect(r.subject).toContain("Data Challenge");
    expect(r.html).toContain("คุณสมบัติที่หัวหน้าทีมต้องการ");
    expect(r.html).toContain("ระดับของคุณถึงเกณฑ์");
    expect(r.html).toContain("&lt;script&gt;");
    expect(r.html).not.toContain("<script>");
    expect(r.html).toContain("Pine &lt;b&gt;");
    expect(r.text).toContain("ม.5 ขึ้นไป");
  });

  it("is a plain notification when the leader set no qualifications", () => {
    const r = savedTeamEmail({ ...team, requirements: null, positions: [] });
    expect(r.html).not.toContain("คุณสมบัติที่หัวหน้าทีมต้องการ");
    expect(r.html).toContain("ดูทีมและขอเข้าร่วม");
  });

  it("reminder subject names the competition, and flags the last call", () => {
    const one = teamReminderEmail({ ...c, items: [{ id: "a", title: "Hack", deadline: "2026-12-08", final: true, openTeams: 0 }] });
    expect(one.subject).toBe("ใกล้ปิดรับแล้ว · มาหาเพื่อนร่วมทีมสำหรับ “Hack” กัน");
    expect(one.html).toContain("/teams/new?competition=a");
    const two = teamReminderEmail({ ...c, items: [{ id: "a", title: "A", deadline: null, final: false, openTeams: 3 }, { id: "b", title: "B", deadline: null, final: false, openTeams: 0 }] });
    expect(two.subject).toContain("2 งานแข่ง");
    expect(two.html).toContain("มี 3 ทีมกำลังรอสมาชิกอย่างคุณอยู่");
  });

  it("has previews for the admin page", () => {
    const s = sampleEmails("https://x.test");
    expect(s.team_reminder.html).toContain("มาหาเพื่อนร่วมทีม");
    expect(s.saved_team.html).toContain("คุณสมบัติที่หัวหน้าทีมต้องการ");
  });
});
