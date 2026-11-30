import "server-only";
import { z } from "zod";
import { generateStructured, type AiResult } from "@/lib/ai/gemini";
import { DIFFICULTY_LABELS, type DraftQuestion, type Objective } from "./types";
import type { AiReview } from "./validation";

/* ------------------------------------------------------------------ */
/* Generation                                                          */
/* ------------------------------------------------------------------ */

const GENERATOR_RULES = `คุณเป็นผู้ออกข้อสอบวัดสมรรถนะของแพลตฟอร์ม StudentCompete สำหรับนักเรียนมัธยมและนักศึกษาไทย
กฎที่ห้ามละเมิด:
- ออกข้อสอบเฉพาะเนื้อหาใน allowed_topics ของจุดประสงค์การเรียนรู้ที่ให้มาเท่านั้น
- ห้ามใช้แนวคิด คำสั่ง ไลบรารี หรือความรู้ใน excluded_topics หรือ forbidden_terms หรือที่เกินระดับความสามารถที่กำหนด
- เพิ่มความยากได้ด้วยจำนวนขั้นตอนการคิด บริบทของสถานการณ์ และการประยุกต์แนวคิดเดิมเท่านั้น ห้ามเพิ่มความยากด้วยแนวคิดขั้นสูงที่ไม่อยู่ในขอบเขต
- ข้อสอบเป็นปรนัยตัวเลือกเดียว มีคำตอบถูกเพียงข้อเดียวที่ชัดเจน ตัวลวงต้องผิดอย่างชัดเจนแต่สมเหตุสมผล (มาจากความเข้าใจผิดที่พบบ่อย)
- ห้ามใช้ตัวเลือก "ถูกทุกข้อ" "ผิดทุกข้อ" ห้ามถามแบบปฏิเสธซ้อน ห้ามใช้คำกำกวม
- คำอธิบายเฉลยต้องอธิบายเหตุผลทีละขั้น และบอกว่าตัวลวงแต่ละตัวผิดเพราะอะไร
- ใช้ภาษาไทยที่เหมาะกับวัยผู้เรียน โค้ดและชื่อคำสั่งใช้ภาษาอังกฤษตามจริง
- ข้อสอบแต่ละข้อในชุดต้องต่างกันจริง ไม่ใช่เปลี่ยนแค่ตัวเลขหรือชื่อตัวแปร
- ตอบเป็น JSON ตาม schema เท่านั้น`;

const questionSchema = z.object({
  prompt: z.string().min(10).max(1500),
  code: z.string().max(2000).nullable(),
  choices: z.array(z.object({ id: z.enum(["a", "b", "c", "d", "e"]), text: z.string().min(1).max(400) })).min(3).max(5),
  correct_choice: z.enum(["a", "b", "c", "d", "e"]),
  explanation: z.string().min(20).max(2000),
  distractor_rationale: z.array(z.object({ choice: z.enum(["a", "b", "c", "d", "e"]), why_wrong: z.string().max(400) })).max(4),
  difficulty: z.number().int().min(1).max(5),
  objective_code: z.string().max(40),
  topics_used: z.array(z.string().max(120)).max(8),
});
const generationSchema = z.object({ questions: z.array(questionSchema).min(1).max(10) });

export type GenerationSpec = {
  skill: { id: number; name_th: string; name_en: string; domain_th: string };
  level: number;
  levelDescriptor: string;
  objective: Objective;
  difficulty: number;
  count: number;
  /** a few existing prompts so the model avoids repeating them */
  avoid: string[];
  educationLevel?: string;
};

export async function generateQuestionsAi(userId: string, spec: GenerationSpec): Promise<AiResult<DraftQuestion[]>> {
  const d = DIFFICULTY_LABELS[spec.difficulty as 1];
  const res = await generateStructured({
    userId,
    feature: "question_generate",
    system: GENERATOR_RULES,
    looseSchema: true,
    temperature: 0.8,
    maxOutputTokens: 8192,
    timeoutMs: 50_000,
    schema: generationSchema,
    instruction: `ออกข้อสอบ ${spec.count} ข้อ ตามข้อกำหนดใน INPUT ทุกข้อต้องมี difficulty = ${spec.difficulty} และ objective_code = "${spec.objective.code}"
ระดับความยาก ${d.code} (${d.th}) หมายถึง: ${d.how}
topics_used ให้ระบุหัวข้อจาก allowed_topics ที่ข้อนั้นใช้`,
    input: {
      skill_domain: spec.skill.domain_th,
      skill: `${spec.skill.name_th} (${spec.skill.name_en})`,
      subskill: spec.objective.subskill_name_th,
      learning_objective: { code: spec.objective.code, description: spec.objective.description_th },
      allowed_topics: spec.objective.allowed_topics,
      excluded_topics: spec.objective.excluded_topics,
      forbidden_terms: spec.objective.forbidden_terms.map((t) => t.trim()),
      proficiency_level: { level: spec.level, can_do: spec.levelDescriptor },
      difficulty: { code: d.code, meaning: d.how, scale: Object.values(DIFFICULTY_LABELS).map((x) => `${x.code}: ${x.how}`) },
      assessment_type: "objective, single correct answer",
      question_format: "multiple choice, 4 options a-d",
      number_of_questions: spec.count,
      student_level: spec.educationLevel ?? "มัธยมปลายและมหาวิทยาลัย",
      do_not_repeat_these_existing_questions: spec.avoid.slice(0, 25),
    },
  });
  if (!res.ok) return res;
  return {
    ok: true,
    model: res.model,
    data: res.data.questions.map((q) => ({
      ...q,
      distractor_rationale: Object.fromEntries(q.distractor_rationale.map((x) => [x.choice, x.why_wrong])),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Semantic review (a second, independent call)                        */
/* ------------------------------------------------------------------ */

const REVIEWER_RULES = `คุณเป็นผู้ตรวจข้อสอบอิสระ หน้าที่คือหาปัญหา ไม่ใช่ชมข้อสอบ
- แก้โจทย์แต่ละข้อด้วยตนเองก่อน โดยไม่มีเฉลยให้ แล้วตอบรหัสตัวเลือกที่ถูกใน solved_choice
- ตัดสินว่าโจทย์ใช้ความรู้นอก allowed_topics หรือเกินระดับความสามารถที่กำหนดหรือไม่ ถ้าต้องใช้ความรู้ที่ไม่อยู่ในรายการ ให้ in_scope = false และระบุแนวคิดนั้น
- ambiguous = true ถ้ามีคำตอบที่ถูกได้มากกว่าหนึ่งข้อ ถ้อยคำตีความได้หลายแบบ หรือไม่มีตัวเลือกที่ถูก
- estimated_difficulty 1-5 เทียบภายในระดับความสามารถเดียวกันเท่านั้น
- ตอบเป็น JSON ตาม schema เท่านั้น`;

const reviewSchema = z.object({
  reviews: z.array(z.object({
    index: z.number().int().min(0),
    solved_choice: z.enum(["a", "b", "c", "d", "e"]),
    skill_aligned: z.boolean(),
    objective_aligned: z.boolean(),
    in_scope: z.boolean(),
    out_of_scope_concepts: z.array(z.string().max(120)).max(6),
    level_appropriate: z.boolean(),
    estimated_difficulty: z.number().int().min(1).max(5),
    ambiguous: z.boolean(),
    issues: z.array(z.string().max(240)).max(6),
  })),
});

export async function reviewQuestionsAi(userId: string, spec: Omit<GenerationSpec, "count" | "avoid" | "difficulty">, questions: DraftQuestion[]): Promise<AiResult<(AiReview | null)[]>> {
  const res = await generateStructured({
    userId,
    feature: "question_review",
    system: REVIEWER_RULES,
    looseSchema: true,
    temperature: 0,
    maxOutputTokens: 4096,
    timeoutMs: 45_000,
    schema: reviewSchema,
    instruction: "ตรวจข้อสอบทุกข้อใน INPUT.questions ตอบหนึ่งรายการต่อข้อ ใช้ index ตามลำดับใน INPUT (เริ่มที่ 0)",
    input: {
      skill: `${spec.skill.name_th} (${spec.skill.name_en})`,
      proficiency_level: { level: spec.level, can_do: spec.levelDescriptor },
      learning_objective: { code: spec.objective.code, description: spec.objective.description_th },
      allowed_topics: spec.objective.allowed_topics,
      excluded_topics: spec.objective.excluded_topics,
      // The answer key is deliberately NOT sent: the reviewer must solve each question itself.
      questions: questions.map((q, index) => ({ index, prompt: q.prompt, code: q.code ?? null, choices: q.choices, labeled_difficulty: q.difficulty })),
    },
  });
  if (!res.ok) return res;
  const byIndex = new Map(res.data.reviews.map((r) => [r.index, r]));
  return { ok: true, model: res.model, data: questions.map((_, i) => byIndex.get(i) ?? null) };
}

/* ------------------------------------------------------------------ */
/* Calibration analysis                                                */
/* ------------------------------------------------------------------ */

const ANALYST_RULES = `คุณเป็นนักวัดผลการศึกษาที่ช่วยผู้ดูแลตีความสถิติข้อสอบ
- สถิติทุกตัวคำนวณมาแล้วด้วยโค้ด ห้ามคำนวณใหม่หรือแต่งตัวเลขเพิ่ม อ้างอิงตัวเลขจาก INPUT เท่านั้น
- อย่าสรุปว่าตอบถูกน้อย = ยากเกินไป ให้พิจารณาสาเหตุอื่นก่อน: ถ้อยคำกำกวม เฉลยผิด จุดประสงค์ไม่ชัด เนื้อหานอกขอบเขต โครงสร้างข้อสอบไม่ดี หรือเป็นช่องว่างความรู้จริง
- ระบุข้อจำกัดของหลักฐานเสมอ (จำนวนตัวอย่าง อคติของกลุ่มตัวอย่าง)
- ถ้าเสนอข้อสอบฉบับปรับปรุง ต้องอยู่ในจุดประสงค์และ allowed_topics เดิม และระดับความสามารถเดิมเท่านั้น
- ตอบเป็นภาษาไทย เป็น JSON ตาม schema`;

const analysisSchema = z.object({
  action: z.enum(["keep", "adjust_difficulty", "rewrite_wording", "improve_choices", "fix_answer_key", "replace", "retire", "expert_review"]),
  likely_causes: z.array(z.string().max(300)).max(5),
  rationale: z.string().min(20).max(1500),
  evidence_limitations: z.array(z.string().max(300)).max(5),
  proposed_difficulty: z.number().int().min(1).max(5).nullable(),
  revised_question: questionSchema.nullable(),
});
export type CalibrationAnalysis = z.infer<typeof analysisSchema>;

export async function analyzeQuestionAi(userId: string, input: {
  question: { prompt: string; code: string | null; choices: { id: string; text: string }[]; correct_choice: string; explanation: string; difficulty: number };
  objective: Objective;
  level: number;
  levelDescriptor: string;
  stats: Record<string, unknown>;
  ruleSuggestion: string | null;
}): Promise<AiResult<CalibrationAnalysis>> {
  return generateStructured({
    userId,
    feature: "question_calibration",
    system: ANALYST_RULES,
    looseSchema: true,
    temperature: 0.2,
    maxOutputTokens: 4096,
    timeoutMs: 45_000,
    schema: analysisSchema,
    instruction: `วิเคราะห์สถิติของข้อสอบใน INPUT แล้วเสนอการดำเนินการหนึ่งอย่าง
ถ้า action เป็น rewrite_wording, improve_choices, fix_answer_key หรือ replace ให้ส่ง revised_question ที่ใช้ objective_code "${input.objective.code}" มาด้วย ถ้าไม่ใช่ให้ revised_question = null
ถ้า action เป็น adjust_difficulty ให้ใส่ proposed_difficulty`,
    input: {
      question: input.question,
      learning_objective: { code: input.objective.code, description: input.objective.description_th, allowed_topics: input.objective.allowed_topics, excluded_topics: input.objective.excluded_topics },
      proficiency_level: { level: input.level, can_do: input.levelDescriptor },
      statistics_computed_by_code: input.stats,
      rule_based_suggestion: input.ruleSuggestion,
    },
  });
}

export function toDraft(q: z.infer<typeof questionSchema>): DraftQuestion {
  return { ...q, distractor_rationale: Object.fromEntries(q.distractor_rationale.map((x) => [x.choice, x.why_wrong])) };
}
