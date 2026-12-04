import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PublicPortfolioView, type PublicPortfolioData } from "@/components/portfolio/public-view";
import { toEnglish } from "@/lib/i18n/translate";

const base: PublicPortfolioData = {
  p: { full_name: "มินต์", education_level: null, academic_year: null, faculty: null, institution: null, bio: null },
  projects: [], entries: [], achievements: [], certs: [], evidence: [], levels: [], urls: {},
  skillNames: { 101: "การเขียนโปรแกรม Python", 102: "การพัฒนาเว็บ", 103: "อัลกอริทึมและโครงสร้างข้อมูล" },
};
const render = (d: Partial<PublicPortfolioData>) => renderToStaticMarkup(createElement(PublicPortfolioView, { ...base, ...d }));

describe("public portfolio skills", () => {
  it("shows estimated levels with what the student can do at that level", () => {
    const html = render({
      levels: [{ skill_id: 101, level: 2, status: "assessed", method: "test" }],
      estimates: [{ skill_id: 102, level: 3, confidence: "medium" }, { skill_id: 101, level: 1, confidence: "low" }],
      canDo: { 101: { "2": { can_do: "เขียนลูปได้" } }, 102: { "3": { can_do: "พัฒนาเว็บแอปได้" } } },
    });
    expect(html).toContain("ระดับคาดการณ์จากหลักฐาน");
    expect(html).toContain("พัฒนาเว็บแอปได้");
    expect(html).toContain("เขียนลูปได้");
    // An assessed skill never also shows an estimate.
    expect(html.match(/การเขียนโปรแกรม Python/g)).toHaveLength(1);
  });

  it("falls back to the general level description when a skill has no rubric", () => {
    const html = render({ estimates: [{ skill_id: 103, level: 1, confidence: "low" }] });
    expect(html).toContain("เข้าใจแนวคิดหลักและทำตามขั้นตอนที่มีคำแนะนำได้");
  });

  it("shows the profile photo", () => {
    expect(render({ avatarUrl: "https://x.test/a.png" })).toContain('src="https://x.test/a.png"');
  });

  it("has English for the new text", () => {
    for (const t of ["ระดับคาดการณ์จากหลักฐาน", "AI ประมาณจากผลงานและหลักฐานในพอร์ตโฟลิโอ ยังไม่ได้ยืนยันด้วยการประเมิน", "หลักฐานยังไม่พอให้ระบุระดับของทักษะนี้"])
      expect(toEnglish(t)).toBeTruthy();
  });
});
