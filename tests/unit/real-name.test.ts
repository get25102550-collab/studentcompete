import { describe, expect, it } from "vitest";
import { nameKey, realNameProblem } from "@/lib/real-name";
import { missingProfileFields, profileIsComplete } from "@/lib/profile-complete";
import { fullNameEn, onboardingStep1, signUpSchema } from "@/lib/validation";

describe("real full name", () => {
  it.each(["สมชาย ใจดี", "ศรัณยา ต้นประเสริฐ", "Somchai Jaidee", "John F. Kennedy", "Mary-Jane O'Neil", "  สมชาย   ใจดี "])("accepts %s", (n) => {
    expect(realNameProblem(n)).toBeNull();
  });
  it.each([
    "นอร์ท", "ชิดยาดน่อ", "STUDENT COMPETE", "ฐิตาภรณ์ สุขร่องช้างk", "สมชาย ใจดี2", "นาย สมชาย ใจดี", "นางสาวสมหญิง ใจดี",
    "ด.ช. สมชาย ใจดี", "Mr. John Smith", "test user", "aaa bbb", "ก ใจดี", "", "ทดสอบ ระบบ",
  ])("rejects %s", (n) => {
    expect(realNameProblem(n)).not.toBeNull();
  });
  it("treats names that differ only by spaces, dots or case as the same", () => {
    expect(nameKey("สมชาย ใจดี")).toBe(nameKey("สมชายใจดี"));
    expect(nameKey("Somchai  Jaidee")).toBe(nameKey("somchai jaidee"));
    expect(nameKey("สมชาย​ ใจดี")).toBe(nameKey("สมชาย ใจดี"));
  });
  it("is used by the sign-up and onboarding forms", () => {
    expect(signUpSchema.safeParse({ full_name: "นอร์ท", full_name_en: "North Smith", email: "a@b.co", password: "abcd1234", accept: "on" }).success).toBe(false);
    expect(onboardingStep1.safeParse({ full_name: "สมชาย ใจดี", full_name_en: "Somchai Jaidee", education_level: "university", institution: "มหาวิทยาลัย", academic_year: "2" }).success).toBe(true);
    expect(fullNameEn.safeParse("North").success).toBe(false);
  });
});

describe("profile completeness", () => {
  const ok = { full_name: "สมชาย ใจดี", full_name_en: "Somchai Jaidee", education_level: "university", institution: "มหาวิทยาลัยธรรมศาสตร์", academic_year: 2, onboarding_completed_at: "2026-12-01T00:00:00Z" };
  it("counts a finished profile with a real name", () => {
    expect(profileIsComplete(ok)).toBe(true);
  });
  it("lists what an older account still needs", () => {
    expect(missingProfileFields({ ...ok, full_name: "นอร์ท", education_level: null, institution: null, academic_year: null })).toEqual(["full_name", "education_level", "institution", "academic_year"]);
    expect(profileIsComplete({ ...ok, onboarding_completed_at: null })).toBe(false);
  });
});
