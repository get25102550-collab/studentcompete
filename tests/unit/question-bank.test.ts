import { describe, expect, it } from "vitest";
import { combineValidation, contentHash, deterministicChecks, trigramSimilarity, type AiReview } from "@/lib/question-bank/validation";
import { coverageOf, nextAdaptiveState, pickPracticeQuestion, selectStandardized, validateDistribution, weakObjectives, type Candidate } from "@/lib/question-bank/selection";
import { computeItemStats, isValid, pointBiserial, ruleRecommendation, sampleTier, type ResponseRow } from "@/lib/question-bank/stats";
import { decideStandardized, scoreBank } from "@/lib/question-bank/scoring";
import type { DraftQuestion, Objective } from "@/lib/question-bank/types";

const objective: Objective = {
  id: 1, skill_id: 101, subskill_code: "variables", subskill_name_th: "ตัวแปร", code: "PY1.VAR", proficiency_level: 1,
  description_th: "ใช้ตัวแปร", allowed_topics: ["ตัวแปร (variables)", "การกำหนดค่า (assignment)"],
  excluded_topics: ["การเขียนโปรแกรมเชิงวัตถุ", "machine learning"], forbidden_terms: ["class ", "def ", "import ", "for "],
};
const good: DraftQuestion = {
  prompt: "หลังรันโค้ดต่อไปนี้ ตัวแปร x มีค่าเท่าใด", code: "x = 3\nx = x + 2", choices: [{ id: "a", text: "3" }, { id: "b", text: "5" }, { id: "c", text: "2" }, { id: "d", text: "32" }],
  correct_choice: "b", explanation: "บรรทัดที่สองนำค่าเดิมของ x (3) บวก 2 แล้วกำหนดกลับให้ x จึงได้ 5", difficulty: 3, objective_code: "PY1.VAR", topics_used: ["การกำหนดค่า"],
};
const ctx = { objective, requested: { skill_id: 101, proficiency_level: 1, difficulty: 3 }, existing: [], batch: [] as DraftQuestion[] };
const aiOk: AiReview = { skill_aligned: true, objective_aligned: true, in_scope: true, out_of_scope_concepts: [], level_appropriate: true, estimated_difficulty: 3, solved_choice: "b", ambiguous: false, issues: [] };

describe("question validation", () => {
  it("passes a well-formed in-scope question", () => {
    const det = deterministicChecks(good, ctx);
    expect(det.every((s) => s.ok)).toBe(true);
    expect(combineValidation(det, good, aiOk).status).toBe("validated");
  });
  it("rejects out-of-scope concepts (Python L1 must not use OOP/loops)", () => {
    const q = { ...good, code: "class A:\n    x = 3" };
    const det = deterministicChecks(q, ctx);
    expect(det.find((s) => s.stage === "content_scope")!.severity).toBe("reject");
    expect(combineValidation(det, q, aiOk).status).toBe("rejected");
  });
  it("rejects when the AI reviewer flags out-of-scope even if keywords pass", () => {
    const det = deterministicChecks(good, ctx);
    expect(combineValidation(det, good, { ...aiOk, in_scope: false, out_of_scope_concepts: ["recursion"] }).status).toBe("rejected");
  });
  it("rejects a wrong answer key (independent solve disagrees)", () => {
    expect(combineValidation(deterministicChecks(good, ctx), good, { ...aiOk, solved_choice: "a" }).status).toBe("rejected");
  });
  it("structural problems are rejected", () => {
    const q = { ...good, correct_choice: "e" };
    expect(deterministicChecks(q, ctx).find((s) => s.stage === "structure")!.ok).toBe(false);
    const dup = { ...good, choices: [{ id: "a", text: "5" }, { id: "b", text: "5" }, { id: "c", text: "2" }] };
    expect(deterministicChecks(dup, ctx).find((s) => s.stage === "structure")!.ok).toBe(false);
  });
  it("detects exact and near duplicates", () => {
    const existing = [{ id: "1", prompt: good.prompt + good.code, hash: contentHash(good) }];
    expect(deterministicChecks(good, { ...ctx, existing }).find((s) => s.stage === "duplicate")!.ok).toBe(false);
    expect(trigramSimilarity("หลังรันโค้ดต่อไปนี้ ตัวแปร x มีค่าเท่าใด", "หลังรันโค้ดต่อไปนี้ ตัวแปร y มีค่าเท่าใด")).toBeGreaterThan(0.8);
  });
  it("ambiguous wording and AI-unavailable both go to human review, never straight to publish", () => {
    const q = { ...good, choices: [...good.choices.slice(0, 3), { id: "d", text: "ถูกทุกข้อ" }] };
    expect(combineValidation(deterministicChecks(q, ctx), q, aiOk).status).toBe("needs_review");
    expect(combineValidation(deterministicChecks(good, ctx), good, null).status).toBe("needs_review");
  });
  it("difficulty mismatch goes to review", () => {
    expect(combineValidation(deterministicChecks(good, ctx), good, { ...aiOk, estimated_difficulty: 5 }).status).toBe("needs_review");
  });
});

const pool = (perCell: number, objectives = [1, 2, 3, 4]): Candidate[] => {
  const out: Candidate[] = [];
  for (const o of objectives) for (let d = 1; d <= 5; d++) for (let i = 0; i < perCell; i++) out.push({ versionId: `v${o}-${d}-${i}`, questionId: `q${o}-${d}-${i}`, objectiveId: o, difficulty: d });
  return out;
};
const bp = { total_questions: 20, difficulty_distribution: { "1": 4, "2": 5, "3": 5, "4": 4, "5": 2 } };

describe("standardized selection", () => {
  it("matches the blueprint's difficulty distribution exactly and covers every objective", () => {
    const r = selectStandardized({ blueprint: bp, objectiveIds: [1, 2, 3, 4], pool: pool(3), recent: new Set(), seed: "attempt-1" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const byD = [1, 2, 3, 4, 5].map((d) => r.picks.filter((p) => p.difficulty === d).length);
    expect(byD).toEqual([4, 5, 5, 4, 2]);
    const cov = coverageOf(r.picks, [1, 2, 3, 4]);
    for (const n of cov.values()) expect(n).toBeGreaterThanOrEqual(4);
    expect(new Set(r.picks.map((p) => p.questionId)).size).toBe(20);
  });
  it("two students get comparable coverage and the same difficulty distribution", () => {
    const a = selectStandardized({ blueprint: bp, objectiveIds: [1, 2, 3, 4], pool: pool(3), recent: new Set(), seed: "A" });
    const b = selectStandardized({ blueprint: bp, objectiveIds: [1, 2, 3, 4], pool: pool(3), recent: new Set(), seed: "B" });
    if (!a.ok || !b.ok) throw new Error("selection failed");
    const counts = (x: Candidate[]) => [1, 2, 3, 4].map((o) => x.filter((p) => p.objectiveId === o).length);
    for (let i = 0; i < 4; i++) expect(Math.abs(counts(a.picks)[i] - counts(b.picks)[i])).toBeLessThanOrEqual(1);
  });
  it("is reproducible for the same seed", () => {
    const x = selectStandardized({ blueprint: bp, objectiveIds: [1, 2, 3, 4], pool: pool(3), recent: new Set(), seed: "same" });
    const y = selectStandardized({ blueprint: bp, objectiveIds: [1, 2, 3, 4], pool: pool(3), recent: new Set(), seed: "same" });
    expect(x).toEqual(y);
  });
  it("avoids recently seen questions when the bank allows", () => {
    const p = pool(3);
    const recent = new Set(p.filter((c) => c.questionId.endsWith("-0")).map((c) => c.questionId));
    const r = selectStandardized({ blueprint: bp, objectiveIds: [1, 2, 3, 4], pool: p, recent, seed: "s" });
    if (!r.ok) throw new Error("selection failed");
    expect(r.reusedRecent).toBe(0);
    expect(r.picks.some((c) => recent.has(c.questionId))).toBe(false);
  });
  it("reports a shortfall instead of serving an incomplete standardized test", () => {
    const p = pool(1).filter((c) => c.difficulty !== 5);
    const r = selectStandardized({ blueprint: bp, objectiveIds: [1, 2, 3, 4], pool: p, recent: new Set(), seed: "s" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.shortfalls.some((s) => s.difficulty === 5)).toBe(true);
  });
  it("ignores questions outside the blueprint's objectives", () => {
    const r = selectStandardized({ blueprint: { total_questions: 3, difficulty_distribution: { "1": 3 } }, objectiveIds: [1], pool: pool(2, [1, 2]), recent: new Set(), seed: "s" });
    expect(r.ok).toBe(false);
  });
  it("validates distributions", () => {
    expect(validateDistribution({ "1": 4, "2": 5, "3": 5, "4": 4, "5": 2 }, 20)).toBeNull();
    expect(validateDistribution({ "1": 4, "2": 5 }, 20)).not.toBeNull();
    expect(validateDistribution({ "6": 1 }, 1)).not.toBeNull();
  });
});

describe("adaptive practice", () => {
  it("steps up after two correct and down after a miss", () => {
    let s = { difficulty: 2, streak: 0 };
    s = nextAdaptiveState(s, true); expect(s.difficulty).toBe(2);
    s = nextAdaptiveState(s, true); expect(s.difficulty).toBe(3);
    s = nextAdaptiveState(s, false); expect(s.difficulty).toBe(2);
    expect(nextAdaptiveState({ difficulty: 1, streak: 0 }, false).difficulty).toBe(1);
    expect(nextAdaptiveState({ difficulty: 5, streak: 1 }, true).difficulty).toBe(5);
  });
  it("targets the current difficulty and the weakest objective", () => {
    const c = pickPracticeQuestion({ pool: pool(1, [1, 2]), state: { difficulty: 4, streak: 0 }, used: new Set(), recent: new Set(), accuracy: new Map([[1, 0.9], [2, 0.2]]), seed: "x" });
    expect(c?.difficulty).toBe(4);
    expect(c?.objectiveId).toBe(2);
  });
  it("finds weak objectives", () => {
    const w = weakObjectives([{ objectiveId: 1, correct: false }, { objectiveId: 1, correct: false }, { objectiveId: 2, correct: true }, { objectiveId: 2, correct: true }]);
    expect(w.map((x) => x.objectiveId)).toEqual([1]);
  });
});

const row = (i: number, correct: boolean, over: Partial<ResponseRow> = {}): ResponseRow => ({
  userId: `u${i}`, attemptId: `a${i}`, selected: correct ? "b" : "a", correct, skipped: false, responseMs: 20_000, exposure: 1,
  attemptCompleted: true, studentLevel: (i % 3) + 1, restScore: correct ? 0.6 + (i % 5) / 20 : 0.3 + (i % 5) / 20, ...over,
});

describe("item statistics", () => {
  it("does not analyse below the threshold", () => {
    const s = computeItemStats(Array.from({ length: 29 }, (_, i) => row(i, i % 2 === 0)), ["a", "b", "c", "d"], "b", 3);
    expect(s.sample_tier).toBe("insufficient");
    expect(s.point_biserial).toBeNull();
    expect(s.flags).toEqual([]);
    expect(ruleRecommendation(s, 3)).toBeNull();
  });
  it("counts repeated attempts by the same student only once", () => {
    const rows = Array.from({ length: 100 }, (_, i) => row(i % 5, true, { attemptId: `a${i}`, exposure: i < 5 ? 1 : 2 }));
    const s = computeItemStats(rows, ["a", "b", "c", "d"], "b", 3);
    expect(s.total_responses).toBe(100);
    expect(s.valid_responses).toBe(5);
    expect(s.unique_students).toBe(5);
    expect(s.sample_tier).toBe("insufficient");
    expect(s.flags).toContain("low_unique_ratio");
  });
  it("uses the configured tiers by unique students", () => {
    expect(sampleTier(29, 29)).toBe("insufficient");
    expect(sampleTier(30, 30)).toBe("preliminary");
    expect(sampleTier(50, 50)).toBe("candidate");
    expect(sampleTier(120, 40)).toBe("preliminary");
    expect(sampleTier(100, 100)).toBe("reliable");
  });
  it("excludes skipped, implausibly fast and incomplete responses", () => {
    expect(isValid(row(1, true, { skipped: true }))).toBe(false);
    expect(isValid(row(1, true, { responseMs: 500 }))).toBe(false);
    expect(isValid(row(1, true, { attemptCompleted: false }))).toBe(false);
  });
  it("computes difficulty index and positive discrimination", () => {
    const s = computeItemStats(Array.from({ length: 60 }, (_, i) => row(i, i % 3 !== 0)), ["a", "b", "c", "d"], "b", 3);
    expect(s.sample_tier).toBe("candidate");
    expect(s.difficulty_index).toBeCloseTo(40 / 60, 2);
    expect(s.point_biserial!).toBeGreaterThan(0.5);
    expect(s.distractors.c.n).toBe(0);
    expect(s.flags).toContain("unused_distractor");
  });
  it("flags a probable answer-key problem when strong students pick a distractor", () => {
    // strong students (high rest score) choose "a" and are marked wrong
    const rows = Array.from({ length: 60 }, (_, i) => {
      const strong = i % 2 === 0;
      return row(i, !strong, { selected: strong ? "a" : "b", restScore: strong ? 0.9 : 0.3 });
    });
    const s = computeItemStats(rows, ["a", "b", "c", "d"], "b", 3);
    expect(s.flags).toContain("negative_discrimination");
    expect(s.flags).toContain("distractor_attracts_strong");
    expect(ruleRecommendation(s, 3)?.action).toBe("fix_answer_key");
  });
  it("point-biserial matches a hand-computed value", () => {
    expect(pointBiserial([true, true, false, false], [1, 0.8, 0.4, 0.2])!).toBeCloseTo(0.9487, 3);
  });
});

describe("standardized scoring", () => {
  const sc = scoreBank([...Array(15).fill({ correct: true, skipped: false }), ...Array(5).fill({ correct: false, skipped: true })], 20);
  it("passes at the threshold and records the level", () => {
    expect(sc.pct).toBe(75);
    expect(decideStandardized({ score: sc, passPct: 70, level: 2, currentLevel: 1, objectivesCovered: 4, objectivesTotal: 4 }).recordLevel).toBe(2);
  });
  it("never lowers an existing level and never awards level 4 from a test", () => {
    expect(decideStandardized({ score: sc, passPct: 70, level: 1, currentLevel: 3, objectivesCovered: 4, objectivesTotal: 4 }).recordLevel).toBeNull();
    expect(decideStandardized({ score: sc, passPct: 70, level: 4, currentLevel: null, objectivesCovered: 4, objectivesTotal: 4 }).recordLevel).toBeNull();
  });
  it("records nothing when failed", () => {
    expect(decideStandardized({ score: sc, passPct: 80, level: 1, currentLevel: null, objectivesCovered: 4, objectivesTotal: 4 })).toMatchObject({ passed: false, recordLevel: null });
  });
});
