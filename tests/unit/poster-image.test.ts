import { beforeAll, describe, expect, it, vi } from "vitest";

let isOptimizablePoster: typeof import("@/lib/poster-image").isOptimizablePoster;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc123.supabase.co/");
  vi.resetModules();
  ({ isOptimizablePoster } = await import("@/lib/poster-image"));
});

describe("isOptimizablePoster", () => {
  it("accepts posters in this project's public storage", () => {
    expect(isOptimizablePoster("https://abc123.supabase.co/storage/v1/object/public/competition-covers/a/b.jpg")).toBe(true);
    // the project that holds the existing competition covers
    expect(isOptimizablePoster("https://vntqcayqieokwclmfjut.supabase.co/storage/v1/object/public/competition-covers/c.png")).toBe(true);
  });
  it("leaves other hosts, private objects and query strings alone", () => {
    expect(isOptimizablePoster("https://example.org/poster.jpg")).toBe(false);
    expect(isOptimizablePoster("https://other.supabase.co/storage/v1/object/public/x.jpg")).toBe(false);
    expect(isOptimizablePoster("https://abc123.supabase.co/storage/v1/object/sign/x.jpg?token=1")).toBe(false);
    expect(isOptimizablePoster("https://abc123.supabase.co/storage/v1/object/public/x.jpg?v=2")).toBe(false);
    expect(isOptimizablePoster(null)).toBe(false);
    expect(isOptimizablePoster("")).toBe(false);
  });
});
