import { describe, expect, it } from "vitest";
import { profileSchema, usernameSchema } from "@/lib/validation";
import { displayName } from "@/lib/action";

const base = {
  full_name: "สมชาย ใจดี", full_name_en: "Somchai Jaidee", education_level: "university", institution: "จุฬาลงกรณ์มหาวิทยาลัย",
  faculty: "", academic_year: "2", bio: "", learning_goals: "", interests: [], skills_to_develop: [], career_interests: [],
  competition_categories: [], team_preference: "team", experience_level: "none",
};

describe("username", () => {
  it("accepts Thai and English nicknames and empties to null", () => {
    expect(usernameSchema.parse("mint_kung")).toBe("mint_kung");
    expect(usernameSchema.parse("มิ้นท์")).toBe("มิ้นท์");
    expect(usernameSchema.parse("  ")).toBeNull();
  });
  it("rejects spaces, symbols and short names", () => {
    expect(usernameSchema.safeParse("mint kung").success).toBe(false);
    expect(usernameSchema.safeParse("mint!").success).toBe(false);
    expect(usernameSchema.safeParse("ab").success).toBe(false);
  });
  it("needs a username before showing it", () => {
    const r = profileSchema.safeParse({ ...base, username: "", show_username: true });
    expect(r.success).toBe(false);
    expect(profileSchema.safeParse({ ...base, username: "mint", show_username: true }).success).toBe(true);
  });
  it("shows the username only when chosen", () => {
    expect(displayName({ full_name: "สมชาย ใจดี", username: "mint", show_username: true })).toBe("mint");
    expect(displayName({ full_name: "สมชาย ใจดี", username: "mint", show_username: false })).toBe("สมชาย ใจดี");
    expect(displayName({ full_name: "สมชาย ใจดี", username: null, show_username: true })).toBe("สมชาย ใจดี");
  });
});
