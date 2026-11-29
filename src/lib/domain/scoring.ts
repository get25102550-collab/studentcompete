import type { LevelValue } from "./levels";

export type QuestionKey = { id: number; kind: "knowledge" | "application"; correct_option: string };
export type Answers = Record<string, string>;

export type Scoring = {
  knowledge_basic: number;
  knowledge_intermediate: number;
  application_intermediate: number;
};

export const DEFAULT_SCORING: Scoring = { knowledge_basic: 50, knowledge_intermediate: 70, application_intermediate: 70 };

export type ScoreSummary = {
  knowledgeCorrect: number;
  knowledgeTotal: number;
  applicationCorrect: number;
  applicationTotal: number;
  knowledgePct: number;
  applicationPct: number | null;
};

export function scoreAnswers(questions: QuestionKey[], answers: Answers): ScoreSummary {
  let kc = 0, kt = 0, ac = 0, at = 0;
  for (const q of questions) {
    const right = answers[String(q.id)] === q.correct_option;
    if (q.kind === "knowledge") { kt++; if (right) kc++; } else { at++; if (right) ac++; }
  }
  return {
    knowledgeCorrect: kc,
    knowledgeTotal: kt,
    applicationCorrect: ac,
    applicationTotal: at,
    knowledgePct: kt ? Math.round((kc / kt) * 100) : 0,
    applicationPct: at ? Math.round((ac / at) * 100) : null,
  };
}

export type LevelDecision = {
  level: LevelValue;
  /** Plain-language reason shown to the student. */
  rationale: string;
  /** What the student could not demonstrate with this method. */
  ceilingNote: string;
};

/**
 * Deterministic level assignment for a knowledge + application test.
 * Principle: a test alone can never show practical competence, so it caps at
 * Level 3 (and only when application questions are strong). Level 4 needs a
 * reviewed practical task.
 */
export function decideLevelFromTest(s: ScoreSummary, rules: Scoring = DEFAULT_SCORING): LevelDecision {
  const k = s.knowledgePct;
  const a = s.applicationPct;
  const kTxt = `ความรู้ถูก ${s.knowledgeCorrect}/${s.knowledgeTotal} ข้อ (${k}%)`;
  const aTxt = a == null ? "ไม่มีข้อประยุกต์" : `การประยุกต์ถูก ${s.applicationCorrect}/${s.applicationTotal} ข้อ (${a}%)`;
  const base = `${kTxt} และ${aTxt}`;
  const ceilingNote = "ระดับ 4 (ขั้นสูง) ต้องมีงานปฏิบัติที่ผ่านการตรวจตามเกณฑ์ แบบทดสอบอย่างเดียวยืนยันระดับนี้ไม่ได้";

  if (k < rules.knowledge_basic) {
    return { level: 1, rationale: `${base} ยังต่ำกว่าเกณฑ์ระดับพื้นฐาน (ความรู้ ${rules.knowledge_basic}%) จึงอยู่ที่ระดับ 1`, ceilingNote };
  }
  if (a != null && k >= rules.knowledge_intermediate && a >= rules.application_intermediate) {
    return {
      level: 3,
      rationale: `${base} ผ่านเกณฑ์ระดับปานกลาง (ความรู้ ≥ ${rules.knowledge_intermediate}% และการประยุกต์ ≥ ${rules.application_intermediate}%)`,
      ceilingNote,
    };
  }
  const why = a == null
    ? "แบบทดสอบนี้วัดเฉพาะความรู้ จึงยืนยันได้สูงสุดระดับ 2"
    : `ยังไม่ถึงเกณฑ์ระดับปานกลาง (ความรู้ ≥ ${rules.knowledge_intermediate}% และการประยุกต์ ≥ ${rules.application_intermediate}%)`;
  return { level: 2, rationale: `${base} ผ่านเกณฑ์ระดับพื้นฐาน ${why}`, ceilingNote };
}
