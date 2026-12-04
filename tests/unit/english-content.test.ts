import { describe, expect, it } from "vitest";
import { checkEnglish, englishFromForm, saveEnglishContent } from "@/lib/data/english-content";

function fakeDb(error: { code: string; message: string } | null) {
  const calls: unknown[] = [];
  const db = { from: (t: string) => ({ update: (v: unknown) => ({ eq: async (_c: string, id: string) => { calls.push({ t, v, id }); return { error }; } }) }) };
  return { db, calls };
}

describe("English title and description for listings", () => {
  it("reads trimmed values and treats blanks as none", () => {
    const fd = new FormData();
    fd.set("title_en", "  Thailand Coding Challenge  ");
    fd.set("description_en", "   ");
    expect(englishFromForm(fd)).toEqual({ title_en: "Thailand Coding Challenge", description_en: null });
    expect(englishFromForm(new FormData())).toEqual({ title_en: null, description_en: null });
  });

  it("limits the lengths like the Thai fields", () => {
    expect(checkEnglish({ title_en: "x".repeat(201), description_en: null })).toHaveProperty("title_en");
    expect(checkEnglish({ title_en: null, description_en: "x".repeat(4001) })).toHaveProperty("description_en");
    expect(checkEnglish({ title_en: "ok", description_en: "ok" })).toBeNull();
  });

  it("saves on its own update and only touches the English columns", async () => {
    const { db, calls } = fakeDb(null);
    expect(await saveEnglishContent(db, "camps", "id-1", { title_en: "Camp", description_en: null })).toBe("");
    expect(calls).toEqual([{ t: "camps", v: { title_en: "Camp", description_en: null }, id: "id-1" }]);
  });

  it("keeps saving the rest before the migration has run", async () => {
    const missing = { code: "PGRST204", message: "Could not find the 'title_en' column of 'competitions'" };
    expect(await saveEnglishContent(fakeDb(missing).db, "competitions", "id", { title_en: "X", description_en: null })).toMatch(/migration/);
    expect(await saveEnglishContent(fakeDb(missing).db, "competitions", "id", { title_en: null, description_en: null })).toBe("");
  });
});
