import { describe, expect, it } from "vitest";
import { fullNameEn, onboardingStep1, privacySchema, signUpSchema, taskSchema } from "@/lib/validation";
import { validateUpload } from "@/lib/uploads";
import { planLearningPath } from "@/lib/domain/learning-path";
import { safeNext as safeRedirect } from "@/lib/safe-redirect";

describe("validation", () => {
  it("rejects weak passwords and requires consent", () => {
    expect(signUpSchema.safeParse({ full_name: "A", email: "a@b.co", password: "short", accept: "on" }).success).toBe(false);
    expect(signUpSchema.safeParse({ full_name: "A", email: "a@b.co", password: "goodpass1", accept: undefined }).success).toBe(false);
  });
  it("high school year must be 1–6", () => {
    expect(onboardingStep1.safeParse({ full_name: "สมชาย ใจดี", full_name_en: "Somchai Jaidee", education_level: "high_school", institution: "School", faculty: "", academic_year: "7" }).success).toBe(false);
    expect(onboardingStep1.safeParse({ full_name: "สมชาย ใจดี", full_name_en: "Somchai Jaidee", education_level: "high_school", institution: "School", faculty: "", academic_year: "5" }).success).toBe(true);
  });
  it("privacy settings never take a link name from the form (it is generated)", () => {
    const r = privacySchema.safeParse({ is_discoverable: false, portfolio_public: true, show_skills_public: false, public_handle: "someone-else" });
    expect(r.success && "public_handle" in r.data).toBe(false);
  });
  it("English name: Latin letters only, spaces tidied", () => {
    expect(fullNameEn.safeParse("สมชาย ใจดี").success).toBe(false);
    expect(fullNameEn.safeParse("x").success).toBe(false);
    expect(fullNameEn.parse("  Varongwet   Thongjamroon ")).toBe("Varongwet Thongjamroon");
    expect(fullNameEn.safeParse("Mary-Jane O'Neil").success).toBe(true);
  });
  it("task ids must be UUIDs (no trusting arbitrary client ids)", () => {
    expect(taskSchema.safeParse({ team_id: "1 OR 1=1", title: "Do it" }).success).toBe(false);
  });
});

describe("safeRedirect", () => {
  it("only allows same-site paths", () => {
    expect(safeRedirect("/dashboard")).toBe("/dashboard");
    expect(safeRedirect("//evil.com")).not.toContain("evil");
    expect(safeRedirect("https://evil.com")).not.toContain("evil");
  });
});

describe("validateUpload", () => {
  const file = (bytes: number[], type: string, size?: number) => {
    const data = new Uint8Array(size ?? bytes.length);
    data.set(bytes);
    return new File([data], "x", { type });
  };
  it("accepts a real PNG", async () => {
    const r = await validateUpload(file([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0], "image/png"), "avatars", "u1");
    expect(r?.ok).toBe(true);
    if (r?.ok) expect(r.path).toMatch(/^u1\/[0-9a-f-]{36}\.png$/);
  });
  it("rejects a renamed executable pretending to be a PNG", async () => {
    const r = await validateUpload(file([0x4d, 0x5a, 0x90, 0], "image/png"), "avatars", "u1");
    expect(r?.ok).toBe(false);
  });
  it("rejects disallowed types and oversize files", async () => {
    expect((await validateUpload(file([0x25, 0x50, 0x44, 0x46], "application/pdf"), "avatars", "u1"))?.ok).toBe(false);
    expect((await validateUpload(file([0xff, 0xd8, 0xff], "image/jpeg", 3 * 1024 * 1024), "avatars", "u1"))?.ok).toBe(false);
  });
  it("no file → null", async () => {
    expect(await validateUpload(null, "avatars", "u1")).toBeNull();
  });
});

describe("planLearningPath", () => {
  const levels = [
    { level: 3, canDo: "do level 3", objectives: [{ name: "Loops", topics: ["for", "while"] }] },
    { level: 4, canDo: "do level 4", objectives: [] },
  ];
  it("lists what to study for each level up to the target and ends with the level test", () => {
    const steps = planLearningPath({ skillName: "Python", fromLevel: 2, targetLevel: 4, levels, hasPracticalTask: true });
    expect(steps[0]).toMatchObject({ step_kind: "learn", resource_id: null, detail: "Loops: for, while" });
    expect(steps[1].detail).toContain("do level 4");
    expect(steps.at(-1)?.step_kind).toBe("reassess");
    expect(steps.some((s) => s.step_kind === "practice")).toBe(true);
  });
});
