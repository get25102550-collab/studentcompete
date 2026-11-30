import { describe, expect, it } from "vitest";
import { skillRelevance } from "@/lib/domain/interest-skills";
import { sectionTitle } from "@/components/shell/nav";

const skills = [
  { id: 101, code: "python", name_th: "การเขียนโปรแกรม Python", name_en: "Python Programming" },
  { id: 401, code: "ux_design", name_th: "การออกแบบ UX/UI", name_en: "UX/UI Design" },
  { id: 501, code: "presentation", name_th: "การนำเสนอและการพิตช์", name_en: "Presentation & Pitching" },
  { id: 900, code: "robot_arm", name_th: "แขนกลหุ่นยนต์", name_en: "Robot Arms" },
];

describe("skillRelevance", () => {
  it("follows the interests in the profile", () => {
    const a = skillRelevance({ interests: ["เขียนโปรแกรม"] }, skills);
    expect([...a.keys()]).toEqual([101]);
    const b = skillRelevance({ interests: ["ออกแบบ UX/UI", "การนำเสนอ"] }, skills);
    expect([...b.keys()].sort()).toEqual([401, 501]);
  });
  it("ranks skills to develop above interests", () => {
    const r = skillRelevance({ interests: ["ออกแบบ UX/UI"], skills_to_develop: ["Python"] }, skills);
    expect(r.get(101)!.score).toBeGreaterThan(r.get(401)!.score);
  });
  it("matches custom entries and admin-added skills by name", () => {
    expect(skillRelevance({ interests: ["Robot Arms"] }, skills).has(900)).toBe(true);
  });
  it("returns nothing for an empty profile", () => {
    expect(skillRelevance({}, skills).size).toBe(0);
  });
});

describe("sectionTitle", () => {
  it("names the current page for the mobile top bar", () => {
    expect(sectionTitle("/competitions/matches")).toBe("การแข่งขันที่เหมาะกับคุณ");
    expect(sectionTitle("/competitions/abc")).toBe("ค้นหาการแข่งขัน");
    expect(sectionTitle("/settings")).toBe("ตั้งค่า");
    expect(sectionTitle("/teams/123/workspace")).toBe("ทีม");
  });
});
