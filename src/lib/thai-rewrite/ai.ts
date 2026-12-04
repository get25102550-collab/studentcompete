import "server-only";
import { z } from "zod";
import { generateStructured, type AiDb } from "@/lib/ai/gemini";

/** Calls per hour for an admin running the rewrite (each call handles a batch). */
const REWRITE_RATE_LIMIT = Number(process.env.AI_REWRITE_RATE_LIMIT_PER_HOUR || 300);

const EDITOR_RULES = `คุณเป็นบรรณาธิการภาษาไทยของแพลตฟอร์ม StudentCompete (นักเรียนมัธยมและนักศึกษาไทย)
งานของคุณคือขัดเกลาสำนวนของข้อความที่มีอยู่แล้ว ให้อ่านเป็นภาษาไทยที่คนไทยเขียนเอง ไม่ใช่ภาษาแปล
กฎที่ห้ามละเมิด:
- ห้ามเปลี่ยนความหมาย ข้อเท็จจริง เงื่อนไข หรือระดับความยาก ห้ามเพิ่มหรือตัดเนื้อหา
- ตัวเลข วันที่ เวลา จำนวนเงิน ลิงก์ ชื่อเฉพาะ โค้ด ชื่อตัวแปร ชื่อฟังก์ชัน และคำภาษาอังกฤษ ต้องคงไว้ทุกตัวตามเดิม สะกดเหมือนเดิม
- ถ้าข้อความเดิมอ่านเป็นธรรมชาติอยู่แล้ว ให้ตอบ changed = false และส่งข้อความเดิมกลับมา
- แก้เฉพาะจุดที่แปลกจริง เช่น สำนวนแปล ("ทำการ…", "มีความ…" ที่ไม่จำเป็น, "ซึ่ง" ซ้อนหลายชั้น) คำเชื่อมฟุ่มเฟือย ลำดับคำแบบอังกฤษ ศัพท์ที่คนไทยไม่ใช้`;

const questionOut = z.object({
  items: z.array(z.object({
    index: z.number().int().min(0),
    changed: z.boolean(),
    prompt: z.string().min(10).max(1500),
    choices: z.array(z.object({ id: z.string().regex(/^[a-e]$/), text: z.string().min(1).max(500) })).min(3).max(5),
    explanation: z.string().min(20).max(2000),
    distractor_rationale: z.array(z.object({ id: z.string().regex(/^[a-e]$/), text: z.string().max(600) })).nullable().optional(),
    issues: z.array(z.string().max(200)).max(6).default([]),
  })),
});

export type QuestionInput = {
  prompt: string;
  code?: string | null;
  choices: { id: string; text: string }[];
  correct_choice: string;
  explanation: string;
  distractor_rationale?: Record<string, string> | null;
};

/** Rewrites the Thai wording of several questions in one call. Code blocks are sent for context only. */
export async function rewriteQuestions(userId: string, questions: QuestionInput[], db?: AiDb, strict = false) {
  const res = await generateStructured({
    userId, db, feature: "thai_rewrite_question", system: EDITOR_RULES, looseSchema: true,
    rateLimit: REWRITE_RATE_LIMIT, temperature: 0.2, maxOutputTokens: 8192, timeoutMs: 50_000,
    schema: questionOut,
    instruction: `ขัดเกลาภาษาไทยของข้อสอบทุกข้อใน INPUT.questions ตอบหนึ่งรายการต่อข้อ ใช้ index ตามลำดับใน INPUT (เริ่มที่ 0)
- แก้ได้เฉพาะ prompt, ข้อความของ choices, explanation และ distractor_rationale
- คง id ของตัวเลือกและลำดับไว้ตามเดิม คำตอบที่ถูกต้องคือ correct_choice ต้องยังถูกอยู่หลังแก้
- ห้ามแก้ code (ส่งมาให้อ่านประกอบเท่านั้น) และห้ามเพิ่มคำใบ้ที่ทำให้เดาคำตอบได้ง่ายขึ้น
- issues: ระบุคำหรือวลีที่แปลกในข้อความเดิมสั้น ๆ${strict ? STRICT_NOTE : ""}`,
    input: {
      questions: questions.map((q, index) => ({
        index, prompt: q.prompt, code: q.code ?? null, choices: q.choices, correct_choice: q.correct_choice, explanation: q.explanation,
        distractor_rationale: q.distractor_rationale ? Object.entries(q.distractor_rationale).map(([id, text]) => ({ id, text })) : null,
      })),
    },
  });
  if (!res.ok) return res;
  return {
    ok: true as const, model: res.model,
    data: res.data.items.map((it) => ({
      ...it,
      distractor_rationale: it.distractor_rationale ? Object.fromEntries(it.distractor_rationale.map((d) => [d.id, d.text])) : null,
    })),
  };
}

const textOut = z.object({
  items: z.array(z.object({ key: z.string(), changed: z.boolean(), text: z.string().max(4000), issues: z.array(z.string().max(200)).max(6).default([]) })),
});

/** Rewrites short texts: listing descriptions, skill names/descriptions, level descriptors, sub-skill names. */
export const STRICT_NOTE = `\n- รอบนี้ผู้ดูแลอ่านแล้วเห็นว่าข้อความเหล่านี้ยังอ่านแข็งหรือไม่เป็นธรรมชาติ ให้เสนอฉบับที่อ่านลื่นขึ้นทุกข้อความ (changed = true) เว้นแต่ปรับไม่ได้จริง ๆ โดยยังห้ามเปลี่ยนความหมาย`;

export async function rewriteTexts(userId: string, texts: { key: string; kind: string; text: string }[], db?: AiDb, strict = false) {
  return generateStructured({
    userId, db, feature: "thai_rewrite_listing", system: EDITOR_RULES, looseSchema: true,
    rateLimit: REWRITE_RATE_LIMIT, temperature: 0.2, maxOutputTokens: 8192, timeoutMs: 50_000,
    schema: textOut,
    instruction: `ขัดเกลาภาษาไทยของข้อความทุกรายการใน INPUT.texts ตอบหนึ่งรายการต่อข้อความ ใช้ key เดิม
- kind บอกว่าข้อความนั้นคืออะไร เช่น รายละเอียดการแข่งขัน ชื่อทักษะ หรือสิ่งที่ทำได้ในแต่ละระดับ
- ชื่อ (ชื่อทักษะ ชื่อหัวข้อย่อย) ให้แก้เฉพาะเมื่อแปลกจริง และต้องยังสั้นเท่าเดิม
- คงการขึ้นบรรทัดใหม่และหัวข้อย่อยตามเดิม
- issues: ระบุคำหรือวลีที่แปลกในข้อความเดิมสั้น ๆ${strict ? STRICT_NOTE : ""}`,
    input: { texts },
  });
}
