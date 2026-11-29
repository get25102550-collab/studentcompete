import { describe, expect, it } from "vitest";
import { decideLevelFromTest, scoreAnswers, type QuestionKey } from "@/lib/domain/scoring";

const qs = (k: number, a: number): QuestionKey[] => [
  ...Array.from({ length: k }, (_, i) => ({ id: i + 1, kind: "knowledge" as const, correct_option: "a" })),
  ...Array.from({ length: a }, (_, i) => ({ id: 100 + i, kind: "application" as const, correct_option: "b" })),
];
const answer = (q: QuestionKey[], rightK: number, rightA: number) => {
  const out: Record<string, string> = {};
  let k = 0, a = 0;
  for (const x of q) {
    if (x.kind === "knowledge") out[x.id] = k++ < rightK ? "a" : "z";
    else out[x.id] = a++ < rightA ? "b" : "z";
  }
  return out;
};

describe("scoreAnswers", () => {
  it("counts knowledge and application separately", () => {
    const q = qs(4, 2);
    const s = scoreAnswers(q, answer(q, 3, 1));
    expect(s).toMatchObject({ knowledgeCorrect: 3, knowledgeTotal: 4, applicationCorrect: 1, applicationTotal: 2, knowledgePct: 75, applicationPct: 50 });
  });
  it("treats missing answers as wrong and ignores unknown ids", () => {
    const q = qs(2, 0);
    const s = scoreAnswers(q, { "1": "a", "999": "a" });
    expect(s.knowledgeCorrect).toBe(1);
    expect(s.applicationPct).toBeNull();
  });
});

describe("decideLevelFromTest", () => {
  it("knowledge below 50% is Level 1", () => {
    const q = qs(10, 4);
    expect(decideLevelFromTest(scoreAnswers(q, answer(q, 4, 4))).level).toBe(1);
  });
  it("strong knowledge and application gives Level 3", () => {
    const q = qs(10, 4);
    expect(decideLevelFromTest(scoreAnswers(q, answer(q, 8, 3))).level).toBe(3);
  });
  it("weak application caps at Level 2", () => {
    const q = qs(10, 4);
    expect(decideLevelFromTest(scoreAnswers(q, answer(q, 10, 2))).level).toBe(2);
  });
  it("knowledge-only tests cap at Level 2", () => {
    const q = qs(10, 0);
    expect(decideLevelFromTest(scoreAnswers(q, answer(q, 10, 0))).level).toBe(2);
  });
  it("a test can never award Level 4", () => {
    const q = qs(10, 10);
    const d = decideLevelFromTest(scoreAnswers(q, answer(q, 10, 10)));
    expect(d.level).toBe(3);
    expect(d.ceilingNote).toContain("ระดับ 4");
  });
});
