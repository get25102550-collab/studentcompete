import "server-only";
import { createHash } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type AiFailure = "not_configured" | "rate_limited" | "error" | "invalid_output";
export type AiResult<T> = { ok: true; data: T; model: string } | { ok: false; reason: AiFailure };

export const AI_FAILURE_TEXT: Record<AiFailure, string> = {
  not_configured: "ยังไม่ได้ตั้งค่า AI (GEMINI_API_KEY) ระบบแสดงผลจากกฎที่โปร่งใสแทน",
  rate_limited: "ใช้ AI ครบโควตาชั่วโมงนี้แล้ว ลองใหม่ภายหลัง",
  error: "เรียก AI ไม่สำเร็จ ผลลัพธ์ด้านล่างมาจากกฎที่โปร่งใส ไม่ใช่ AI",
  invalid_output: "AI ตอบกลับในรูปแบบที่ตรวจสอบไม่ผ่าน จึงไม่ได้บันทึก",
};

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const EMBED_MODEL = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
const LIMIT = Number(process.env.AI_RATE_LIMIT_PER_HOUR || 30);

export const aiConfigured = () => !!process.env.GEMINI_API_KEY;

let client: GoogleGenAI | null = null;
function ai() {
  if (!process.env.GEMINI_API_KEY) return null;
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

export const SYSTEM_RULES = `คุณเป็นที่ปรึกษาการเรียนรู้ของแพลตฟอร์ม StudentCompete สำหรับนักเรียนมัธยมและนักศึกษาไทย
กฎ:
- ใช้เฉพาะข้อมูลใน INPUT เท่านั้น ห้ามแต่งทักษะ ผลงาน รางวัล หรือหลักฐานที่ไม่มีใน INPUT
- ห้ามอ้างว่าเป็นการรับรองหรือ certification
- ห้ามแต่งข้อมูลการแข่งขัน (วันที่ รางวัล กติกา) ที่ไม่มีใน INPUT
- ไม่ใช้เปอร์เซ็นต์บอกระดับความสามารถ ใช้ชื่อระดับ (เริ่มต้น พื้นฐาน ปานกลาง ขั้นสูง)
- น้ำเสียงแบบพี่เลี้ยง ตรงไปตรงมา ให้กำลังใจโดยไม่เกินจริง ไม่ใช้อีโมจิ
- ตอบเป็นภาษาไทย กระชับ`;

async function underRateLimit(userId: string) {
  const supabase = await createClient();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  return (count ?? 0) < LIMIT;
}

async function logUsage(userId: string, feature: string, ok: boolean) {
  const supabase = await createClient();
  await supabase.from("ai_usage").insert({ user_id: userId, feature, ok });
}

/** Ask Gemini for JSON matching `schema`. Output is validated before it is returned. */
export async function generateStructured<T extends z.ZodType>(opts: {
  userId: string;
  feature: string;
  instruction: string;
  input: unknown;
  schema: T;
}): Promise<AiResult<z.infer<T>>> {
  const g = ai();
  if (!g) return { ok: false, reason: "not_configured" };
  if (!(await underRateLimit(opts.userId))) return { ok: false, reason: "rate_limited" };

  try {
    const res = await g.models.generateContent({
      model: MODEL,
      contents: [{ role: "user", parts: [{ text: `${opts.instruction}\n\nINPUT (JSON):\n${JSON.stringify(opts.input)}` }] }],
      config: {
        systemInstruction: SYSTEM_RULES,
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(opts.schema),
        temperature: 0.3,
        maxOutputTokens: 2048,
        httpOptions: { timeout: 25_000 },
      },
    });
    const text = res.text ?? "";
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      await logUsage(opts.userId, opts.feature, false);
      return { ok: false, reason: "invalid_output" };
    }
    const checked = opts.schema.safeParse(parsed);
    await logUsage(opts.userId, opts.feature, checked.success);
    if (!checked.success) return { ok: false, reason: "invalid_output" };
    return { ok: true, data: checked.data, model: MODEL };
  } catch (e) {
    const status = (e as { status?: number }).status;
    console.error("[gemini]", opts.feature, status ?? "", (e as Error).message?.slice(0, 200));
    await logUsage(opts.userId, opts.feature, false);
    return { ok: false, reason: status === 429 ? "rate_limited" : "error" };
  }
}

/** 768-dim embedding, or null when AI is unavailable. Never throws. */
export async function embed(text: string, task: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" | "SEMANTIC_SIMILARITY" = "RETRIEVAL_DOCUMENT") {
  const g = ai();
  if (!g || !text.trim()) return null;
  try {
    const res = await g.models.embedContent({
      model: EMBED_MODEL,
      contents: text.slice(0, 8000),
      config: { outputDimensionality: 768, taskType: task, httpOptions: { timeout: 15_000 } },
    });
    const v = res.embeddings?.[0]?.values;
    if (!v || v.length !== 768) return null;
    // normalise (gemini-embedding-001 is only pre-normalised at 3072 dims)
    const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    return v.map((x) => x / n);
  } catch (e) {
    console.error("[gemini-embed]", (e as Error).message?.slice(0, 200));
    return null;
  }
}

export const toPgVector = (v: number[]) => `[${v.join(",")}]`;
export const hashInput = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 32);
