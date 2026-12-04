import { describe, expect, it } from "vitest";
import { systemFor } from "@/lib/ai/gemini";
import { THAI_STYLE } from "@/lib/ai/thai-style";
import { combineValidation, deterministicChecks, type AiReview } from "@/lib/question-bank/validation";
import type { DraftQuestion, Objective } from "@/lib/question-bank/types";

describe("Thai writing guide in AI prompts", () => {
  it("is added to Thai answers, including callers with their own rules", () => {
    expect(systemFor({})).toContain(THAI_STYLE);
    expect(systemFor({ language: "th" })).toContain(THAI_STYLE);
    expect(systemFor({ system: "custom rules" })).toBe(`custom rules\n\n${THAI_STYLE}`);
  });
  it("is left out of English answers and calls that write no Thai", () => {
    expect(systemFor({ language: "en" })).not.toContain(THAI_STYLE);
    expect(systemFor({ language: "en" })).toContain("Answer in clear, concise English");
    expect(systemFor({ system: "translate to English", thaiStyle: false })).toBe("translate to English");
  });
});

const objective: Objective = {
  id: 1, skill_id: 101, subskill_code: "variables", subskill_name_th: "ตัวแปร", code: "PY1.VAR", proficiency_level: 1,
  description_th: "ใช้ตัวแปร", allowed_topics: ["ตัวแปร (variables)", "การกำหนดค่า (assignment)"], excluded_topics: [], forbidden_terms: [],
};
const q: DraftQuestion = {
  prompt: "หลังรันโค้ดต่อไปนี้ ตัวแปร x มีค่าเท่าใด", code: "x = 3\nx = x + 2", choices: [{ id: "a", text: "3" }, { id: "b", text: "5" }, { id: "c", text: "2" }, { id: "d", text: "32" }],
  correct_choice: "b", explanation: "บรรทัดที่สองนำค่าเดิมของ x (3) บวก 2 แล้วกำหนดกลับให้ x จึงได้ 5", difficulty: 3, objective_code: "PY1.VAR", topics_used: ["การกำหนดค่า"],
};
const ctx = { objective, requested: { skill_id: 101, proficiency_level: 1, difficulty: 3 }, existing: [], batch: [] as DraftQuestion[] };
const ok: AiReview = { skill_aligned: true, objective_aligned: true, in_scope: true, out_of_scope_concepts: [], level_appropriate: true, estimated_difficulty: 3, solved_choice: "b", ambiguous: false, issues: [] };

describe("AI reviewer's wording check", () => {
  it("sends questions with unnatural Thai to a person instead of rejecting them", () => {
    const r = combineValidation(deterministicChecks(q, ctx), q, { ...ok, language_ok: false, language_issues: ["“ทำการรันโค้ด” → “รันโค้ด”"] });
    expect(r.status).toBe("needs_review");
    expect(r.stages.find((s) => s.stage === "language")?.detail).toContain("ทำการรันโค้ด");
  });
  it("passes natural Thai, and older reviews without the field are unchanged", () => {
    expect(combineValidation(deterministicChecks(q, ctx), q, { ...ok, language_ok: true }).status).toBe("validated");
    const old = combineValidation(deterministicChecks(q, ctx), q, ok);
    expect(old.status).toBe("validated");
    expect(old.stages.some((s) => s.stage === "language")).toBe(false);
  });
});

describe("owner's word list", () => {
  it("tells AI which words to use", async () => {
    const { THAI_STYLE, THAI_TERMS } = await import("@/lib/ai/thai-style");
    expect(THAI_TERMS).toContainEqual(["ทำความสะอาดข้อมูล", "คลีนข้อมูล"]);
    expect(THAI_STYLE).toContain('ใช้ "คลีนข้อมูล" ไม่ใช้ "ทำความสะอาดข้อมูล"');
  });
});
