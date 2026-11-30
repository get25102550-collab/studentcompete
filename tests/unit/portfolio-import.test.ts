import { describe, expect, it } from "vitest";
import { importResultSchema, toDrafts } from "@/lib/portfolio-import";

const item = (over: Record<string, unknown> = {}) => ({
  category: "competition", title: "แข่งหุ่นยนต์ระดับประเทศ", description: null, role: null, organizer: null, team_name: "Team A",
  result: "รองชนะเลิศ", start_date: "2567-08-01", end_date: null, url: null, skill_ids: [1, 999], source: "a.pdf หน้า 2", ...over,
});

describe("portfolio import", () => {
  it("accepts only the five categories", () => {
    expect(importResultSchema.safeParse({ items: [item()], notes: null }).success).toBe(true);
    expect(importResultSchema.safeParse({ items: [item({ category: "exam" })], notes: null }).success).toBe(false);
  });
  it("converts Buddhist-year dates and drops unknown skills", () => {
    const [d] = toDrafts({ items: [item()] as never, notes: null }, new Set([1, 2]));
    expect(d.start_date).toBe("2024-08-01");
    expect(d.skill_ids).toEqual([1]);
    expect(d.team_name).toBe("Team A");
  });
  it("drops malformed dates and non-http links", () => {
    const [d] = toDrafts({ items: [item({ start_date: "ส.ค. 2567", url: "javascript:alert(1)" })] as never, notes: null }, new Set());
    expect(d.start_date).toBe("");
    expect(d.url).toBe("");
  });
});
