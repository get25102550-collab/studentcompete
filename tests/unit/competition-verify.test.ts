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

import { cleanTracks, tracksFromForm, tracksSchema } from "@/lib/competitions/tracks";
import { deriveDates, scheduleFromJson, scheduleOrLegacy, scheduleSchema, syncSchedule } from "@/lib/competitions/schedule";
describe("competition tracks and schedule", () => {
  it("reads tracks with their own schedule from the form", () => {
    const fd = new FormData();
    fd.append("track_name", "ม.ปลาย"); fd.append("track_note", "ทีมละ 3 คน");
    fd.append("track_schedule", JSON.stringify([{ label: "ส่งผลงานรอบแรก", date: "2027-01-10", end_date: null }, { label: "ปิดรับสมัคร", date: "", end_date: null }]));
    fd.append("track_name", ""); fd.append("track_note", ""); fd.append("track_schedule", "[]");
    const t = tracksFromForm(fd);
    expect(t).toEqual([{ name: "ม.ปลาย", schedule: [{ label: "ส่งผลงานรอบแรก", date: "2027-01-10", end_date: null }], note: "ทีมละ 3 คน" }]);
    expect(tracksSchema.safeParse(t).success).toBe(true);
  });
  it("rejects an end date before the start", () => {
    expect(scheduleSchema.safeParse([{ label: "แข่ง", date: "2027-02-02", end_date: "2027-02-01" }]).success).toBe(false);
  });
  it("turns old or AI items with fixed date fields into schedule rows", () => {
    expect(cleanTracks([{ name: " ม.ต้น ", deadline: "2027-01-10", starts_on: "2027-02-01", ends_on: "2027-02-02", note: "" }, { name: "", deadline: "2027-01-01" }]))
      .toEqual([{ name: "ม.ต้น", schedule: [{ label: "ปิดรับสมัคร", date: "2027-01-10", end_date: null }, { label: "วันแข่ง", date: "2027-02-01", end_date: "2027-02-02" }], note: "" }]);
  });
  it("derives deadline and start date from headings the admin wrote", () => {
    const items = scheduleFromJson(JSON.stringify([{ label: "ส่งผลงานรอบแรก", date: "2027-01-05" }, { label: "ปิดรับสมัครรอบสุดท้าย", date: "2027-01-20" }, { label: "วันแข่งขันรอบชิง", date: "2027-02-01" }]));
    expect(deriveDates(items)).toEqual({ deadline: "2027-01-20", starts_on: "2027-02-01" });
    expect(deriveDates([])).toEqual({ deadline: null, starts_on: null });
  });
  it("starts the form from the old columns and keeps the schedule in step with fixes", () => {
    expect(scheduleOrLegacy([], "2027-01-10", null)).toEqual([{ label: "ปิดรับสมัคร", date: "2027-01-10", end_date: null }]);
    expect(syncSchedule([{ label: "ปิดรับสมัคร", date: "2027-01-10", end_date: null }], { deadline: "2027-01-20" })[0].date).toBe("2027-01-20");
  });
  it("includes tracks in the stored values compared with the poster", () => {
    expect(storedValues({ ...base, tracks: [{ name: "ม.ต้น", schedule: [{ label: "ปิดรับสมัคร", date: "2027-01-10", end_date: null }], note: "" }] }).tracks).toBe("ม.ต้น · ปิดรับสมัคร 2027-01-10");
    expect(storedValues(base).tracks).toBe(EMPTY);
  });
});

import { canFix } from "@/lib/competitions/verify-fields";
describe("fix with AI", () => {
  const f = (over: Partial<FieldResult>): FieldResult => ({ key: "deadline", stored: "2027-01-15", status: "mismatch", found: "20 ม.ค. 2570", note: "", source: "poster", source_url: null, ...over });
  it("offers a fix only for mismatched or missing values the AI actually read", () => {
    expect(canFix(f({}))).toBe(true);
    expect(canFix(f({ status: "missing", stored: EMPTY }))).toBe(true);
    expect(canFix(f({ status: "match" }))).toBe(false);
    expect(canFix(f({ found: " " }))).toBe(false);
    expect(canFix(f({ key: "links" }))).toBe(false);
  });
});
