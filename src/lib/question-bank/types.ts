export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type Mode = "standardized" | "practice";

export const DIFFICULTY_LABELS: Record<Difficulty, { code: string; th: string; en: string; how: string }> = {
  1: { code: "D1", th: "ง่ายมาก", en: "Very Easy", how: "จำหรือระบุแนวคิดเดียวโดยตรง" },
  2: { code: "D2", th: "ง่าย", en: "Easy", how: "จำแนกหรือรู้จักแนวคิดในตัวอย่างที่คุ้นเคย" },
  3: { code: "D3", th: "ปานกลาง", en: "Moderate", how: "ตีความหรืออ่านผลลัพธ์ของตัวอย่างสั้น ๆ 1-2 ขั้นตอน" },
  4: { code: "D4", th: "ท้าทาย", en: "Challenging", how: "ประยุกต์แนวคิดในสถานการณ์สั้น ๆ หลายขั้นตอน" },
  5: { code: "D5", th: "ท้าทายมาก", en: "Very Challenging", how: "วิเคราะห์การผสมแนวคิดในขอบเขตเดียวกันหลายขั้นตอน โดยไม่เพิ่มแนวคิดขั้นสูงใหม่" },
};

export const STATUS_LABELS: Record<string, string> = {
  draft: "ฉบับร่าง",
  validated: "ผ่านการตรวจ รออนุมัติ",
  needs_review: "ต้องให้คนตรวจ",
  rejected: "ไม่ผ่าน",
  approved: "ใช้งานอยู่",
  superseded: "ถูกแทนที่ด้วยเวอร์ชันใหม่",
  retired: "เลิกใช้",
};

export type Choice = { id: string; text: string };

export type Objective = {
  id: number;
  skill_id: number;
  subskill_code: string;
  subskill_name_th: string;
  code: string;
  proficiency_level: number;
  description_th: string;
  allowed_topics: string[];
  excluded_topics: string[];
  forbidden_terms: string[];
};

export type Blueprint = {
  id: number;
  skill_id: number;
  proficiency_level: number;
  mode: Mode;
  title: string;
  total_questions: number;
  difficulty_distribution: Record<string, number>;
  objective_ids: number[];
  pass_pct: number;
  time_limit_minutes: number | null;
  repeat_window_days: number;
};

/** A question as produced by the generator (before it is stored). */
export type DraftQuestion = {
  prompt: string;
  code?: string | null;
  choices: Choice[];
  correct_choice: string;
  explanation: string;
  distractor_rationale?: Record<string, string> | null;
  difficulty: number;
  objective_code: string;
  topics_used: string[];
};

export type StageResult = { stage: ValidationStage; ok: boolean; severity: "reject" | "review" | "pass"; detail: string };
export type ValidationStage =
  | "structure"
  | "skill_alignment"
  | "objective_alignment"
  | "content_scope"
  | "proficiency_level"
  | "difficulty"
  | "answer_correctness"
  | "ambiguity"
  | "language"
  | "duplicate";

export const STAGE_LABELS: Record<ValidationStage, string> = {
  structure: "โครงสร้างข้อสอบ",
  skill_alignment: "ตรงกับทักษะ",
  objective_alignment: "ตรงกับจุดประสงค์การเรียนรู้",
  content_scope: "อยู่ในขอบเขตเนื้อหา",
  proficiency_level: "ตรงกับระดับความสามารถ",
  difficulty: "ระดับความยาก",
  answer_correctness: "เฉลยถูกต้อง",
  ambiguity: "ไม่กำกวม",
  language: "ภาษาไทยเป็นธรรมชาติ",
  duplicate: "ไม่ซ้ำกับข้อเดิม",
};
