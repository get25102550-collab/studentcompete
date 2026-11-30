/**
 * Deterministic item statistics (classical test theory). No AI here: every
 * number is computed in code from stored responses.
 */

export type Settings = {
  preliminary_from: number;
  candidate_from: number;
  reliable_from: number;
  min_unique_ratio: number;
};
export const DEFAULT_SETTINGS: Settings = { preliminary_from: 30, candidate_from: 50, reliable_from: 100, min_unique_ratio: 0.8 };

export type Tier = "insufficient" | "preliminary" | "candidate" | "reliable";
export const TIER_LABELS: Record<Tier, string> = {
  insufficient: "ข้อมูลไม่พอ",
  preliminary: "วิเคราะห์เบื้องต้น",
  candidate: "พร้อมพิจารณาปรับเทียบ",
  reliable: "ข้อมูลเพียงพอสำหรับสถิติที่น่าเชื่อถือขึ้น",
};

/** One response row as the analysis sees it (no names, no emails). */
export type ResponseRow = {
  userId: string;
  attemptId: string;
  selected: string | null;
  correct: boolean;
  skipped: boolean;
  responseMs: number | null;
  /** 1 = the first time this student saw this question */
  exposure: number;
  attemptCompleted: boolean;
  /** student's assessed level when the attempt started (null = not assessed) */
  studentLevel: number | null;
  /** the student's score on the rest of the attempt, excluding this question, 0..1 */
  restScore: number | null;
};

export const MIN_PLAUSIBLE_MS = 2000;
export const MAX_PLAUSIBLE_MS = 30 * 60_000;

/**
 * A valid response: from a completed attempt, the student's first exposure to
 * the question, not skipped, and with a plausible response time. Repeated
 * attempts by the same student are therefore never counted as extra students.
 */
export function isValid(r: ResponseRow) {
  return r.attemptCompleted && r.exposure === 1 && !r.skipped && r.responseMs != null && r.responseMs >= MIN_PLAUSIBLE_MS && r.responseMs <= MAX_PLAUSIBLE_MS;
}

export function sampleTier(validResponses: number, uniqueStudents: number, s: Settings = DEFAULT_SETTINGS): Tier {
  // The tier is decided by independent students, not by raw response count.
  const n = Math.min(validResponses, uniqueStudents);
  if (n >= s.reliable_from) return "reliable";
  if (n >= s.candidate_from) return "candidate";
  if (n >= s.preliminary_from) return "preliminary";
  return "insufficient";
}

export function median(xs: number[]) { return quantile(xs, 0.5); }
export function quantile(xs: number[], q: number) {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  const pos = (a.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return Math.round(a[lo] + (a[hi] - a[lo]) * (pos - lo));
}

/** Point-biserial correlation between item correctness (0/1) and a continuous score. */
export function pointBiserial(items: boolean[], scores: number[]) {
  const n = items.length;
  if (n < 3 || scores.length !== n) return null;
  const mean = scores.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(scores.reduce((s, x) => s + (x - mean) ** 2, 0) / n);
  const p = items.filter(Boolean).length / n;
  if (sd === 0 || p === 0 || p === 1) return null;
  const m1 = scores.filter((_, i) => items[i]).reduce((s, x) => s + x, 0) / (p * n);
  const m0 = scores.filter((_, i) => !items[i]).reduce((s, x) => s + x, 0) / ((1 - p) * n);
  return ((m1 - m0) / sd) * Math.sqrt(p * (1 - p));
}

/** Upper/lower 27% groups by rest score. */
export function upperLowerGroups<T extends { restScore: number | null }>(rows: T[]) {
  const scored = rows.filter((r) => r.restScore != null).sort((a, b) => a.restScore! - b.restScore!);
  const k = Math.max(1, Math.round(scored.length * 0.27));
  if (scored.length < 6) return null;
  return { lower: scored.slice(0, k), upper: scored.slice(-k) };
}

export type ItemStats = {
  total_responses: number;
  valid_responses: number;
  unique_students: number;
  skipped: number;
  correct: number;
  difficulty_index: number | null;
  point_biserial: number | null;
  upper_lower_index: number | null;
  mean_ms: number | null;
  median_ms: number | null;
  p25_ms: number | null;
  p75_ms: number | null;
  distractors: Record<string, { n: number; upper: number; lower: number }>;
  student_levels: Record<string, number>;
  sample_tier: Tier;
  flags: Flag[];
  limitations: string[];
};

export type Flag =
  | "possibly_too_easy"
  | "possibly_too_hard_or_flawed"
  | "difficulty_label_mismatch"
  | "poor_discrimination"
  | "negative_discrimination"
  | "distractor_attracts_strong"
  | "unused_distractor"
  | "high_skip_rate"
  | "very_fast"
  | "very_slow"
  | "low_unique_ratio"
  | "narrow_level_spread";

export const FLAG_LABELS: Record<Flag, string> = {
  possibly_too_easy: "อาจง่ายเกินไป (ตอบถูกเกือบทุกคน)",
  possibly_too_hard_or_flawed: "ตอบถูกน้อยมาก: อาจยากเกิน หรือข้อสอบ/เฉลยมีปัญหา",
  difficulty_label_mismatch: "อัตราตอบถูกไม่ตรงกับระดับความยากที่ตั้งไว้",
  poor_discrimination: "แยกคนเก่ง/อ่อนได้ไม่ดี",
  negative_discrimination: "คนที่ได้คะแนนรวมสูงตอบผิดมากกว่า (อาจเฉลยผิดหรือกำกวม)",
  distractor_attracts_strong: "ตัวลวงดึงคนที่ได้คะแนนสูงมากกว่าคำตอบถูก",
  unused_distractor: "มีตัวลวงที่แทบไม่มีใครเลือก",
  high_skip_rate: "ข้ามข้อนี้บ่อย",
  very_fast: "ใช้เวลาตอบสั้นมาก (อาจตรงไปตรงมาเกินไป)",
  very_slow: "ใช้เวลาตอบนานมาก (อาจกำกวมหรือคำนวณมาก)",
  low_unique_ratio: "คำตอบส่วนใหญ่มาจากนักเรียนกลุ่มเล็ก",
  narrow_level_spread: "ผู้ตอบมีระดับความสามารถใกล้กันมาก (อาจมีอคติจากกลุ่มตัวอย่าง)",
};

/** Expected correct-rate band for each difficulty label (within its proficiency level). */
export const EXPECTED_P: Record<number, [number, number]> = { 1: [0.8, 1], 2: [0.65, 0.95], 3: [0.45, 0.8], 4: [0.3, 0.65], 5: [0.15, 0.5] };

export function computeItemStats(rows: ResponseRow[], choiceIds: string[], correctChoice: string, labeledDifficulty: number, settings: Settings = DEFAULT_SETTINGS): ItemStats {
  const valid = rows.filter(isValid);
  const students = new Set(valid.map((r) => r.userId));
  const allStudents = new Set(rows.map((r) => r.userId));
  const correct = valid.filter((r) => r.correct).length;
  const p = valid.length ? correct / valid.length : null;
  const tier = sampleTier(valid.length, students.size, settings);
  const times = valid.map((r) => r.responseMs!).filter((x) => x != null);
  const withRest = valid.filter((r) => r.restScore != null);
  const rpb = tier === "insufficient" ? null : pointBiserial(withRest.map((r) => r.correct), withRest.map((r) => r.restScore!));
  const groups = tier === "insufficient" ? null : upperLowerGroups(valid);
  const pUpper = groups ? groups.upper.filter((r) => r.correct).length / groups.upper.length : null;
  const pLower = groups ? groups.lower.filter((r) => r.correct).length / groups.lower.length : null;
  const ul = pUpper != null && pLower != null ? pUpper - pLower : null;

  const distractors: ItemStats["distractors"] = {};
  for (const id of choiceIds) distractors[id] = { n: 0, upper: 0, lower: 0 };
  for (const r of valid) if (r.selected && distractors[r.selected]) distractors[r.selected].n++;
  if (groups) {
    for (const r of groups.upper) if (r.selected && distractors[r.selected]) distractors[r.selected].upper++;
    for (const r of groups.lower) if (r.selected && distractors[r.selected]) distractors[r.selected].lower++;
  }
  const levels: Record<string, number> = {};
  for (const r of valid) { const k = r.studentLevel ? String(r.studentLevel) : "none"; levels[k] = (levels[k] ?? 0) + 1; }

  const flags: Flag[] = [];
  const limitations: string[] = [];
  const skipped = rows.filter((r) => r.skipped).length;
  if (tier === "insufficient") {
    limitations.push(`มีคำตอบที่ใช้ได้จากนักเรียนต่างคน ${Math.min(valid.length, students.size)} คน ต่ำกว่าเกณฑ์ ${settings.preliminary_from} จึงยังไม่วิเคราะห์`);
  } else {
    if (p != null && p >= 0.95) flags.push("possibly_too_easy");
    if (p != null && p <= 0.2) flags.push("possibly_too_hard_or_flawed");
    const band = EXPECTED_P[labeledDifficulty];
    if (p != null && band && (p < band[0] - 0.1 || p > band[1] + 0.05)) flags.push("difficulty_label_mismatch");
    if (rpb != null && rpb < 0) flags.push("negative_discrimination");
    else if (rpb != null && rpb < 0.15) flags.push("poor_discrimination");
    if (groups) {
      const key = distractors[correctChoice];
      for (const [id, d] of Object.entries(distractors)) {
        if (id === correctChoice) continue;
        if (d.upper > key.upper && d.upper >= 2) { flags.push("distractor_attracts_strong"); break; }
      }
    }
    if (Object.entries(distractors).some(([id, d]) => id !== correctChoice && d.n / Math.max(1, valid.length) < 0.03)) flags.push("unused_distractor");
    const md = median(times);
    if (md != null && md < 5000) flags.push("very_fast");
    if (md != null && md > 4 * 60_000) flags.push("very_slow");
    if (rows.length && skipped / rows.length > 0.15) flags.push("high_skip_rate");
    const valuesLv = Object.values(levels);
    if (valid.length && Math.max(...valuesLv) / valid.length > 0.85) { flags.push("narrow_level_spread"); limitations.push("ผู้ตอบส่วนใหญ่อยู่ระดับเดียวกัน ผลอาจไม่สะท้อนนักเรียนทุกระดับ"); }
    if (rpb == null) limitations.push("คำนวณค่าอำนาจจำแนกไม่ได้ (ข้อมูลคะแนนรวมไม่แปรผันพอ)");
    if (tier === "preliminary") limitations.push("เป็นการวิเคราะห์เบื้องต้น ยังไม่ควรใช้ปรับข้อสอบ");
  }
  if (allStudents.size && rows.length && allStudents.size / rows.length < settings.min_unique_ratio) {
    flags.push("low_unique_ratio");
    limitations.push(`มีคำตอบ ${rows.length} ครั้ง แต่มาจากนักเรียน ${allStudents.size} คน (ทำซ้ำหลายครั้ง) นับเฉพาะครั้งแรกของแต่ละคน`);
  }
  limitations.push("ค่าเกณฑ์จำนวนตัวอย่างเป็นค่าตั้งต้นเพื่อการทำงาน ไม่ใช่หลักฐานความเที่ยงตรงทางสถิติ");

  return {
    total_responses: rows.length,
    valid_responses: valid.length,
    unique_students: students.size,
    skipped,
    correct,
    difficulty_index: p == null ? null : round(p, 3),
    point_biserial: rpb == null ? null : round(rpb, 3),
    upper_lower_index: ul == null ? null : round(ul, 3),
    mean_ms: times.length ? Math.round(times.reduce((s, x) => s + x, 0) / times.length) : null,
    median_ms: median(times),
    p25_ms: quantile(times, 0.25),
    p75_ms: quantile(times, 0.75),
    distractors,
    student_levels: levels,
    sample_tier: tier,
    flags,
    limitations,
  };
}

const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

export type RuleAction = "keep" | "adjust_difficulty" | "rewrite_wording" | "improve_choices" | "fix_answer_key" | "replace" | "retire" | "expert_review";
export const ACTION_LABELS: Record<RuleAction, string> = {
  keep: "คงไว้",
  adjust_difficulty: "ปรับระดับความยาก",
  rewrite_wording: "เขียนโจทย์ใหม่ให้ชัด",
  improve_choices: "ปรับตัวเลือก",
  fix_answer_key: "ตรวจ/แก้เฉลย",
  replace: "แทนด้วยข้อใหม่",
  retire: "เลิกใช้",
  expert_review: "ส่งผู้เชี่ยวชาญตรวจ",
};

/**
 * Turn flags into a recommendation. Only for calibration candidates or better:
 * a preliminary sample never produces a change proposal.
 */
export function ruleRecommendation(s: Pick<ItemStats, "sample_tier" | "flags" | "difficulty_index">, labeledDifficulty: number): { action: RuleAction; rationale: string; proposedDifficulty?: number } | null {
  if (s.sample_tier === "insufficient" || s.sample_tier === "preliminary") return null;
  const f = new Set(s.flags);
  const p = s.difficulty_index;
  if (f.has("negative_discrimination") && (f.has("distractor_attracts_strong") || f.has("possibly_too_hard_or_flawed")))
    return { action: "fix_answer_key", rationale: "คนที่ได้คะแนนรวมสูงเลือกตัวลวงมากกว่าคำตอบที่เฉลย อาจเฉลยผิดหรือมีมากกว่าหนึ่งคำตอบที่ถูก ต้องให้คนตรวจเฉลยก่อน" };
  if (f.has("negative_discrimination"))
    return { action: "expert_review", rationale: "ค่าอำนาจจำแนกติดลบ: คนเก่งตอบผิดมากกว่าคนอ่อน ต้องตรวจว่าโจทย์กำกวมหรือเฉลยมีปัญหา" };
  if (f.has("possibly_too_hard_or_flawed"))
    return { action: "expert_review", rationale: "ตอบถูกน้อยมาก ยังสรุปไม่ได้ว่ายากเกินไป อาจเกิดจากโจทย์กำกวม เฉลยผิด เนื้อหานอกขอบเขต หรือเป็นช่องว่างความรู้จริง" };
  if (f.has("distractor_attracts_strong") || (f.has("poor_discrimination") && f.has("very_slow")))
    return { action: "rewrite_wording", rationale: "โจทย์หรือตัวลวงอาจทำให้คนที่เข้าใจดีสับสน ควรเขียนให้ชัดขึ้น" };
  if (f.has("unused_distractor") && f.has("poor_discrimination"))
    return { action: "improve_choices", rationale: "มีตัวลวงที่ไม่มีใครเลือกและข้อนี้แยกคนเก่ง/อ่อนได้ไม่ดี ควรปรับตัวลวงให้สมเหตุสมผลขึ้น" };
  if (f.has("difficulty_label_mismatch") && p != null) {
    const target = Object.entries(EXPECTED_P).map(([d, [lo, hi]]) => ({ d: Number(d), dist: p < lo ? lo - p : p > hi ? p - hi : 0 })).sort((a, b) => a.dist - b.dist || Math.abs(a.d - labeledDifficulty) - Math.abs(b.d - labeledDifficulty))[0].d;
    if (target !== labeledDifficulty)
      return { action: "adjust_difficulty", rationale: `อัตราตอบถูก ${Math.round(p * 100)}% ใกล้กับช่วงของ D${target} มากกว่า D${labeledDifficulty} ที่ตั้งไว้`, proposedDifficulty: target };
  }
  if (f.has("possibly_too_easy"))
    return { action: "adjust_difficulty", rationale: "ตอบถูกเกือบทุกคน อาจง่ายเกินไปสำหรับระดับที่ตั้งไว้", proposedDifficulty: Math.max(1, labeledDifficulty - 1) };
  if (f.has("poor_discrimination") || f.has("unused_distractor"))
    return { action: "improve_choices", rationale: "ข้อนี้ยังแยกนักเรียนได้ไม่ดี ปรับตัวลวงอาจช่วยได้" };
  return null;
}
