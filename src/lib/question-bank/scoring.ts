/**
 * Deterministic scoring for bank-based assessments.
 *
 * Standardized: a fixed blueprint at one proficiency level. Passing it is
 * evidence for that level only. Tests still cap at Level 3 (Level 4 needs a
 * reviewed practical task, same rule as the original scorer), and a pass never
 * lowers a level the student already has.
 *
 * Practice: never produces a skill level. Its score is feedback only.
 */
import { LEVELS } from "@/lib/domain/levels";

export type BankScore = { correct: number; answered: number; total: number; pct: number };

export function scoreBank(rows: { correct: boolean; skipped: boolean }[], total: number): BankScore {
  const correct = rows.filter((r) => r.correct).length;
  const answered = rows.filter((r) => !r.skipped).length;
  // Unanswered and skipped questions count as not correct.
  return { correct, answered, total, pct: total ? Math.round((correct / total) * 100) : 0 };
}

export type StandardizedDecision = {
  passed: boolean;
  /** level to record in assessment_results, or null = record nothing */
  recordLevel: 1 | 2 | 3 | null;
  rationale: string;
};

export function decideStandardized(opts: {
  score: BankScore;
  passPct: number;
  level: number;
  currentLevel: number | null;
  /** objectives with no correct answer at all (shown, not used to fail) */
  objectivesCovered: number;
  objectivesTotal: number;
}): StandardizedDecision {
  const { score, passPct, level, currentLevel } = opts;
  const name = LEVELS[level - 1]?.th ?? `ระดับ ${level}`;
  const base = `ตอบถูก ${score.correct}/${score.total} ข้อ (${score.pct}%) เกณฑ์ผ่านคือ ${passPct}% ของแบบประเมินมาตรฐานระดับ ${level} (${name})`;
  if (score.pct < passPct) {
    return { passed: false, recordLevel: null, rationale: `${base} ยังไม่ผ่าน ระดับทักษะเดิมของคุณไม่เปลี่ยน` };
  }
  if (level >= 4) {
    return { passed: true, recordLevel: null, rationale: `${base} ผ่านแล้ว แต่ระดับ 4 ต้องยืนยันด้วยงานปฏิบัติที่ผ่านการตรวจ แบบทดสอบอย่างเดียวยืนยันไม่ได้` };
  }
  if (currentLevel != null && currentLevel >= level) {
    return { passed: true, recordLevel: null, rationale: `${base} ผ่านแล้ว ระดับปัจจุบันของคุณ (ระดับ ${currentLevel}) สูงกว่าหรือเท่ากันอยู่แล้วจึงไม่เปลี่ยน` };
  }
  return { passed: true, recordLevel: level as 1 | 2 | 3, rationale: `${base} ผ่านเกณฑ์ จึงยืนยันระดับ ${level} (${name}) ครอบคลุมจุดประสงค์ ${opts.objectivesCovered}/${opts.objectivesTotal} ข้อ` };
}
