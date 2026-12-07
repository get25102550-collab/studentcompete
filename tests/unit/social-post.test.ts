import { describe, expect, it } from "vitest";
import { deriveDates } from "@/lib/competitions/schedule";
import { autoRibbon, buildSocialPost, cleanHighlights, dateRange, feeLabel, scheduleRows, socialCaption, socialPostUrl } from "@/lib/competitions/social-post";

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
    expect(p.facts.map((f) => f.label)).toEqual(["ผู้สมัคร", "ค่าสมัคร"]);
    expect(p.facts[0].value).toContain("ทีมละ 3 คน");
    // no stored schedule: rows come from the deadline / start columns
    expect(p.schedule.map((i) => i.label)).toEqual(["ปิดรับสมัคร", "วันเริ่มแข่ง"]);
    expect(p.highlights.length).toBeGreaterThan(0);
    expect(p.url).toBe(socialPostUrl("https://studentcompete.online", base.id));
    expect(p.url).toContain("/explore/");
    const custom = buildSocialPost(base, "https://x.test", { highlights: ["ทุน 1 แสน", " ", "เมนเทอร์"], title: "หัวข้อใหม่" });
    expect(custom.highlights).toEqual(["ทุน 1 แสน", "เมนเทอร์"]);
    expect(custom.title).toBe("หัวข้อใหม่");
  });

  it("uses the admin's own schedule headings and categories", () => {
    const sched = [
      { label: "เปิดรับสมัคร", date: "2027-01-01", end_date: "2027-01-31" },
      { label: "ปิดรับสมัคร", date: "2027-01-31", end_date: null },
      { label: "ส่งผลงานรอบแรก", date: "2027-02-14", end_date: null },
      { label: "ประกาศผลรอบคัดเลือก", date: "2027-02-20", end_date: null },
      { label: "รอบชิงชนะเลิศ", date: "2027-02-28", end_date: "2027-03-02" },
      { label: "ประกาศผล", date: "2027-03-05", end_date: null },
    ];
    const p = buildSocialPost({ ...base, schedule: sched, tracks: [{ name: "ม.ต้น", schedule: [], note: "" }, { name: "ม.ปลาย", schedule: [], note: "" }] }, "https://x.test");
    expect(p.schedule.map((i) => i.label)).toEqual(sched.map((i) => i.label));
    expect(p.highlights[0]).toBe("2 ประเภท: ม.ต้น, ม.ปลาย");
    expect(p.highlightsTitle).toBe("รายละเอียด");
    const rows = scheduleRows(p.schedule, 5, new Date("2027-01-10T00:00:00Z"));
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({ label: "เปิดรับสมัคร", hot: false });
    expect(rows[1]).toMatchObject({ label: "ปิดรับสมัคร", hot: true });
    expect(deriveDates(sched)).toEqual({ deadline: "2027-01-31", starts_on: null });
    expect(rows[4].label).toBe("และอีก 2 รายการ");
    expect(scheduleRows(p.schedule, 6, new Date("2027-02-16T00:00:00Z"))[2].past).toBe(true);
    expect(socialCaption(p)).toContain("• ส่งผลงานรอบแรก:");
  });

  it("falls back to each category's schedule", () => {
    const p = buildSocialPost({ ...base, schedule: [], tracks: [{ name: "ม.ต้น", schedule: [{ label: "ปิดรับสมัคร", date: "2027-01-10", end_date: null }], note: "" }] }, "https://x.test");
    expect(p.schedule).toEqual([{ label: "ม.ต้น · ปิดรับสมัคร", date: "2027-01-10", end_date: null }]);
  });

  it("writes compact date ranges", () => {
    expect(dateRange("2027-02-14", "2027-02-15")).toMatch(/^14–15 /);
    expect(dateRange("2027-02-28", "2027-03-02")).toMatch(/^28 .+ – 2 /);
    expect(dateRange("2027-02-14", null)).not.toContain("–");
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
