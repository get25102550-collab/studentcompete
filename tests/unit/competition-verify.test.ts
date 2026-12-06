import { describe, expect, it } from "vitest";
import { EMPTY, fieldStatus, linkSources, overallStatus, storedValues, verifyInputKey, type FieldResult, type VerifyCompetition } from "@/lib/competitions/verify-fields";

const base: VerifyCompetition = {
  id: "c1", title: "Hackathon", organizer: "มหาวิทยาลัย A", deadline: "2027-01-15", starts_on: null,
  eligibility_levels: ["high_school"], min_year: 4, max_year: 6, eligibility_note: null, format: "team", team_size_min: 2, team_size_max: 3,
  location_type: "onsite", location: "กรุงเทพฯ", official_url: "https://example.org/", poster_url: "https://x.supabase.co/p.jpg",
  extra_links: [{ label: "สมัคร", url: "https://forms.gle/abc", note: "" }, { label: "ซ้ำ", url: "https://example.org/", note: "" }],
  fee_items: [{ label: "ค่าสมัครต่อทีม", amount: 0, note: "" }],
};
const field = (status: FieldResult["status"]): FieldResult => ({ key: "deadline", stored: "x", status, found: "", note: "", source: null, source_url: null });

describe("competition verification", () => {
  it("writes stored values as readable Thai text", () => {
    const s = storedValues(base);
    expect(s.eligibility).toBe("นักเรียนมัธยม · ชั้นปี ม.4–ม.6");
    expect(s.team).toBe("แข่งเป็นทีม · 2–3 คน");
    expect(s.fees).toBe("ค่าสมัครต่อทีม ฟรี");
    expect(s.starts_on).toBe(EMPTY);
  });
  it("reads the official site first, then extra links in order, without duplicates", () => {
    expect(linkSources(base).map((l) => l.url)).toEqual(["https://example.org/", "https://forms.gle/abc"]);
  });
  it("marks a value the source has but the database lacks as missing", () => {
    expect(fieldStatus(EMPTY, "mismatch", "1 ก.พ. 2570")).toBe("missing");
    expect(fieldStatus("2027-01-15", "mismatch", "20 ม.ค. 2570")).toBe("mismatch");
    expect(fieldStatus("2027-01-15", "not_found", "")).toBe("not_found");
  });
  it("puts mismatches above missing values above matches", () => {
    expect(overallStatus([field("match"), field("mismatch"), field("missing")])).toBe("mismatch");
    expect(overallStatus([field("match"), field("missing")])).toBe("missing");
    expect(overallStatus([field("match"), field("not_found")])).toBe("ok");
    expect(overallStatus([field("not_found")])).toBe("unverified");
    expect(overallStatus([field("not_found")], "AI อ่านไม่สำเร็จ")).toBe("error");
  });
  it("changes the input key when the data is edited", () => {
    expect(verifyInputKey({ ...base, deadline: "2027-01-20" })).not.toBe(verifyInputKey(base));
  });
});
