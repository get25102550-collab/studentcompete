import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: vi.fn(async () => "th") }));
import { insightKey, THAI_STYLE_VERSION } from "@/lib/ai/features";
import { hashInput } from "@/lib/ai/gemini";
import { THAI_STYLE_SINCE } from "@/lib/ai/thai-style";

describe("Thai style refresh", () => {
  const input = { skill: "Python", level: 2 };
  it("gives Thai analyses a new cache key so old wording is not reused", () => {
    expect(hashInput(insightKey(input, "th", "profile_analysis"))).not.toBe(hashInput(input));
    expect(insightKey(input, "th", "path_tips")).toEqual({ input, thaiStyle: THAI_STYLE_VERSION });
  });
  it("keeps level estimates and English answers on their old keys", () => {
    expect(insightKey(input, "th", "level_estimate")).toBe(input);
    expect(insightKey(input, "en", "profile_analysis")).toEqual({ input, language: "en" });
  });
  it("has a valid cutoff time", () => {
    expect(Number.isNaN(Date.parse(THAI_STYLE_SINCE))).toBe(false);
  });
});
