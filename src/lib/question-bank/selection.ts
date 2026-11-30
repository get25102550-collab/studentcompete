/**
 * Deterministic question selection (no AI).
 *
 * Standardized: fill the blueprint's difficulty distribution exactly, spread the
 * questions across the blueprint's learning objectives as evenly as possible,
 * and prefer questions the student has not seen recently. Randomness comes from
 * a seed (the attempt id), so the same attempt always gets the same set and the
 * choice is reproducible for audits.
 *
 * Practice: one question at a time, difficulty moves up after two correct
 * answers in a row and down after a wrong one, and weak objectives get more
 * questions.
 */
import type { Blueprint, Difficulty } from "./types";

export type Candidate = { versionId: string; questionId: string; objectiveId: number; difficulty: number };

/** Small, fast deterministic PRNG (mulberry32) seeded from a string. */
export function seededRandom(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], rand: () => number) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function distributionOf(bp: Pick<Blueprint, "difficulty_distribution">): Record<Difficulty, number> {
  const d = bp.difficulty_distribution;
  return { 1: Number(d["1"] ?? 0), 2: Number(d["2"] ?? 0), 3: Number(d["3"] ?? 0), 4: Number(d["4"] ?? 0), 5: Number(d["5"] ?? 0) };
}

export function validateDistribution(dist: Record<string, number>, total: number): string | null {
  const keys = Object.keys(dist);
  if (keys.some((k) => !["1", "2", "3", "4", "5"].includes(k))) return "ระดับความยากต้องเป็น D1-D5";
  const vals = Object.values(dist);
  if (vals.some((v) => !Number.isInteger(v) || v < 0)) return "จำนวนข้อต้องเป็นจำนวนเต็มไม่ติดลบ";
  const sum = vals.reduce((s, v) => s + v, 0);
  if (sum !== total) return `ผลรวมของแต่ละระดับ (${sum}) ต้องเท่ากับจำนวนข้อทั้งหมด (${total})`;
  return null;
}

export type Shortfall = { difficulty: Difficulty; objectiveId: number | null; needed: number };
export type SelectionResult =
  | { ok: true; picks: Candidate[]; reusedRecent: number }
  | { ok: false; shortfalls: Shortfall[] };

/**
 * Pick questions for a standardized attempt.
 * @param recent question ids the student saw within the blueprint's repeat window
 */
export function selectStandardized(opts: {
  blueprint: Pick<Blueprint, "difficulty_distribution" | "total_questions">;
  objectiveIds: number[];
  pool: Candidate[];
  recent: Set<string>;
  seed: string;
}): SelectionResult {
  const rand = seededRandom(opts.seed);
  const dist = distributionOf(opts.blueprint);
  const objectives = [...opts.objectiveIds].sort((a, b) => a - b);
  const inScope = opts.pool.filter((c) => objectives.includes(c.objectiveId));
  const usedQuestions = new Set<string>();
  const picks: Candidate[] = [];
  const shortfalls: Shortfall[] = [];
  let reusedRecent = 0;
  // Count how many picks each objective has so far, to balance coverage.
  const perObjective = new Map<number, number>(objectives.map((o) => [o, 0]));

  for (const d of [1, 2, 3, 4, 5] as Difficulty[]) {
    const need = dist[d];
    if (!need) continue;
    const atLevel = shuffle(inScope.filter((c) => c.difficulty === d), rand);
    for (let k = 0; k < need; k++) {
      // Objective order for this slot: least covered first, ties broken by seeded order.
      const order = shuffle(objectives, rand).sort((a, b) => (perObjective.get(a)! - perObjective.get(b)!));
      let chosen: Candidate | undefined;
      // Pass 1: fresh question, least-covered objective. Pass 2: any fresh question. Pass 3: allow recent.
      for (const allowRecent of [false, true]) {
        for (const o of order) {
          chosen = atLevel.find((c) => c.objectiveId === o && !usedQuestions.has(c.questionId) && (allowRecent || !opts.recent.has(c.questionId)));
          if (chosen) break;
        }
        if (chosen) { if (allowRecent) reusedRecent++; break; }
      }
      if (!chosen) {
        shortfalls.push({ difficulty: d, objectiveId: null, needed: need - k });
        break;
      }
      usedQuestions.add(chosen.questionId);
      perObjective.set(chosen.objectiveId, (perObjective.get(chosen.objectiveId) ?? 0) + 1);
      picks.push(chosen);
    }
  }
  if (shortfalls.length) {
    // Point the shortfall at the objective with the fewest questions at that difficulty.
    for (const s of shortfalls) {
      const counts = objectives.map((o) => ({ o, n: inScope.filter((c) => c.objectiveId === o && c.difficulty === s.difficulty).length }));
      counts.sort((a, b) => a.n - b.n);
      s.objectiveId = counts[0]?.o ?? null;
    }
    return { ok: false, shortfalls };
  }
  // Present in order of difficulty (easy first) but shuffle within a difficulty.
  return { ok: true, picks, reusedRecent };
}

/** Coverage check used by the admin page and tests: is every objective present? */
export function coverageOf(picks: Candidate[], objectiveIds: number[]) {
  const by = new Map<number, number>(objectiveIds.map((o) => [o, 0]));
  for (const p of picks) by.set(p.objectiveId, (by.get(p.objectiveId) ?? 0) + 1);
  return by;
}

/* ------------------------------ adaptive practice ------------------------------ */

export type AdaptiveState = { difficulty: number; streak: number };
export const START_STATE: AdaptiveState = { difficulty: 2, streak: 0 };

/** Two right in a row → one step harder; a wrong answer or skip → one step easier. */
export function nextAdaptiveState(s: AdaptiveState, correct: boolean): AdaptiveState {
  if (!correct) return { difficulty: Math.max(1, s.difficulty - 1), streak: 0 };
  const streak = s.streak + 1;
  if (streak >= 2) return { difficulty: Math.min(5, s.difficulty + 1), streak: 0 };
  return { difficulty: s.difficulty, streak };
}

/**
 * Next practice question: target difficulty first (then nearest), prefer the
 * student's weakest objective, avoid questions already in this attempt and,
 * when possible, ones seen recently.
 */
export function pickPracticeQuestion(opts: {
  pool: Candidate[];
  state: AdaptiveState;
  used: Set<string>;
  recent: Set<string>;
  /** objectiveId → accuracy 0..1 from the student's history (missing = unknown) */
  accuracy: Map<number, number>;
  seed: string;
}): Candidate | null {
  const rand = seededRandom(opts.seed);
  const avail = opts.pool.filter((c) => !opts.used.has(c.questionId));
  if (!avail.length) return null;
  const weakness = (o: number) => (opts.accuracy.has(o) ? opts.accuracy.get(o)! : 0.5);
  const scored = shuffle(avail, rand).map((c) => ({
    c,
    score: Math.abs(c.difficulty - opts.state.difficulty) * 10 + (opts.recent.has(c.questionId) ? 5 : 0) + weakness(c.objectiveId) * 3,
  }));
  scored.sort((a, b) => a.score - b.score);
  return scored[0].c;
}

/** Objectives where the student is weak in practice (shown as feedback, not a level). */
export function weakObjectives(rows: { objectiveId: number; correct: boolean }[], minAnswers = 2, below = 0.6) {
  const agg = new Map<number, { n: number; c: number }>();
  for (const r of rows) { const a = agg.get(r.objectiveId) ?? { n: 0, c: 0 }; a.n++; if (r.correct) a.c++; agg.set(r.objectiveId, a); }
  return [...agg.entries()].filter(([, a]) => a.n >= minAnswers && a.c / a.n < below).map(([o, a]) => ({ objectiveId: o, accuracy: a.c / a.n, answered: a.n }));
}
