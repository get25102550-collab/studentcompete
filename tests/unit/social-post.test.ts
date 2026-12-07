import { describe, expect, it } from "vitest";
import { autoRibbon, buildSocialPost, cleanHighlights, feeLabel, socialCaption, socialPostUrl } from "@/lib/competitions/social-post";

const base = {
  id: "11111111-2222-3333-4444-555555555555", title: "แฮกกาธอนสีเขียว", organizer: "ชมรมตัวอย่าง", category: "นวัตกรรม",
  deadline: "2027-01-31", starts_on: "2027-02-14", published_at: "2027-01-01T00:00:00Z", created_at: "2027-01-01T00:00:00Z",
  eligibility_levels: ["high_school" as const], format: "team" as const, team_size_min: 3, team_size_max: 3,
  location_type: "online" as const, location: null, fee_items: [{ label: "ค่าสมัคร", amount: 0, note: "" }],
};

describe("social post", () => {
  it("picks a ribbon from publish date and deadline", () => {
    expect(autoRibbon(base, new Date("2027-01-05T00:00:00Z"))).toBe("งานแข่งใหม่");
    expect(autoRibbon(base, new Date("2027-01-20T00:00:00Z"))).toBe("เปิดรับสมัคร");
    expect(autoRibbon(base, new Date("2027-01-28T00:00:00Z"))).toBe("ใกล้ปิดรับสมัคร");
    expect(autoRibbon(base, new Date("2027-02-02T00:00:00Z"))).toBeNull();
  });

  it("summarises fees", () => {
    expect(feeLabel([{ label: "a", amount: 0, note: "" }])).toBe("ฟรี");
    expect(feeLabel([{ label: "a", amount: 500, note: "" }])).toBe("500 บาท");
    expect(feeLabel([{ label: "a", amount: 500, note: "" }, { label: "b", amount: 300, note: "" }])).toBe("เริ่มต้น 300 บาท");
    expect(feeLabel(null)).toBeNull();
  });

  it("builds facts, highlights and a tracked link", () => {
    const p = buildSocialPost(base, "https://studentcompete.online/", { ribbon: "none" }, new Date("2027-01-05T00:00:00Z"));
    expect(p.ribbon).toBeNull();
    expect(p.facts.map((f) => f.label)).toEqual(["ปิดรับสมัคร", "วันแข่ง", "ผู้สมัคร", "ค่าสมัคร"]);
    expect(p.facts[2].value).toContain("ทีมละ 3 คน");
    expect(p.highlights.length).toBeGreaterThan(0);
    expect(p.url).toBe(socialPostUrl("https://studentcompete.online", base.id));
    expect(p.url).toContain("/explore/");
    const custom = buildSocialPost(base, "https://x.test", { highlights: ["ทุน 1 แสน", " ", "เมนเทอร์"], title: "หัวข้อใหม่" });
    expect(custom.highlights).toEqual(["ทุน 1 แสน", "เมนเทอร์"]);
    expect(custom.title).toBe("หัวข้อใหม่");
  });

  it("keeps at most 4 highlights and writes a caption", () => {
    expect(cleanHighlights("a\nb\nc\nd\ne")).toHaveLength(4);
    const cap = socialCaption(buildSocialPost(base, "https://studentcompete.online"));
    expect(cap).toContain("ปิดรับสมัคร:");
    expect(cap).toContain("https://studentcompete.online/explore/");
    expect(cap).not.toContain("utm_source");
    expect(cap).toMatch(/#StudentCompete/);
  });
});
