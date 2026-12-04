import "server-only";
import { createHash } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";
import { THAI_STYLE } from "./thai-style";

/**
 * Database used for rate limiting and usage logs. Defaults to the signed-in
 * user's session; scheduled jobs (no session) pass the service-role client.
 */
export type AiDb = SupabaseClient<Database>;

export type AiFailure = "not_configured" | "rate_limited" | "error" | "invalid_output";
export type AiResult<T> = { ok: true; data: T; model: string } | { ok: false; reason: AiFailure };

export const AI_FAILURE_TEXT: Record<AiFailure, string> = {
  not_configured: "ยังไม่ได้ตั้งค่า AI (GEMINI_API_KEY) ระบบแสดงผลจากกฎที่โปร่งใสแทน",
  rate_limited: "ใช้ AI ครบโควตาชั่วโมงนี้แล้ว ลองใหม่ภายหลัง",
  error: "เรียก AI ไม่สำเร็จ ผลลัพธ์ด้านล่างมาจากกฎที่โปร่งใส ไม่ใช่ AI",
  invalid_output: "AI ตอบกลับในรูปแบบที่ตรวจสอบไม่ผ่าน จึงไม่ได้บันทึก",
};

// Google retires model versions for new keys, and busy models answer 503.
// Try each model in turn; GEMINI_MODEL (if set) goes first.
const MODELS = [...new Set([process.env.GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-latest"].filter(Boolean) as string[])];
const retryable = (e: unknown) => { const st = (e as { status?: number }).status; return st === 404 || st === 429 || st === 500 || st === 503 || (e as Error).name === "AbortError" || /timed? ?out/i.test((e as Error).message ?? ""); };

async function withModels<T>(run: (model: string) => Promise<T>): Promise<{ value: T; model: string }> {
  let last: unknown;
  let quota: unknown;
  for (const model of MODELS) {
    try { return { value: await run(model), model }; } catch (e) {
      last = e;
      if ((e as { status?: number }).status === 429) quota = e;
      console.warn("[gemini] model", model, "failed:", (e as { status?: number }).status ?? "", (e as Error).message?.slice(0, 120));
      if (!retryable(e)) break;
    }
  }
  // A quota error is the real cause even if a later fallback model only says "not found".
  throw quota ?? last;
}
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

/** The system instruction: the persona (or a caller's own rules) plus the Thai writing guide when the answer is Thai. */
export function systemFor(opts: { system?: string; language?: "th" | "en"; thaiStyle?: boolean }) {
  const en = opts.language === "en";
  const base = opts.system ?? (en
    ? SYSTEM_RULES.replace("- ตอบเป็นภาษาไทย กระชับ", "- Answer in clear, concise English. Level names: Beginner, Basic, Intermediate, Advanced")
    : SYSTEM_RULES);
  return (opts.thaiStyle ?? !en) ? `${base}\n\n${THAI_STYLE}` : base;
}

async function underRateLimit(userId: string, limit = LIMIT, feature?: string, db?: AiDb) {
  const supabase = db ?? await createClient();
  const since = new Date(Date.now() - 3600_000).toISOString();
  let q = supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  if (feature) q = q.eq("feature", feature);
  const { count } = await q;
  return (count ?? 0) < limit;
}

async function logUsage(userId: string, feature: string, ok: boolean, db?: AiDb) {
  const supabase = db ?? await createClient();
  await supabase.from("ai_usage").insert({ user_id: userId, feature, ok });
}

const LIMIT_KEYS = new Set(["minLength", "maxLength", "minItems", "maxItems", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "pattern", "$schema"]);
function stripLimits(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(stripLimits);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).filter(([k]) => !LIMIT_KEYS.has(k)).map(([k, v]) => [k, stripLimits(v)]));
  return x;
}

/** Ask Gemini for JSON matching `schema`. Output is validated before it is returned. */
export async function generateStructured<T extends z.ZodType>(opts: {
  userId: string;
  feature: string;
  instruction: string;
  input: unknown;
  schema: T;
  /** Language of the answer. Admin curation stays Thai (it is stored as site content). */
  language?: "th" | "en";
  /** Replace the default mentor persona (used by question generation and review). */
  system?: string;
  /** Add the Thai writing guide (default: yes, unless the answer is in English). Off for calls that write no Thai. */
  thaiStyle?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  /**
   * Send Gemini a schema without length/count limits. Large schemas with many
   * limits are refused ("too many states"); the zod schema still enforces every
   * limit on the answer before it is used.
   */
  looseSchema?: boolean;
  /** Calls per hour for this user, counting every AI feature. Default: AI_RATE_LIMIT_PER_HOUR (30). */
  rateLimit?: number;
  /** Extra cap on calls per hour for this feature alone (for expensive calls such as file analysis). */
  featureLimit?: number;
  /** Files (PDF or images) sent with the prompt, as base64. */
  files?: { mimeType: string; data: string }[];
  /** Database for rate limits and usage logs (scheduled jobs). Default: the user's session. */
  db?: AiDb;
}): Promise<AiResult<z.infer<T>>> {
  const g = ai();
  if (!g) return { ok: false, reason: "not_configured" };
  if (!(await underRateLimit(opts.userId, opts.rateLimit, undefined, opts.db))) return { ok: false, reason: "rate_limited" };
  if (opts.featureLimit != null && !(await underRateLimit(opts.userId, opts.featureLimit, opts.feature, opts.db))) return { ok: false, reason: "rate_limited" };

  try {
    const { value: res, model } = await withModels((model) => g.models.generateContent({
      model,
      contents: [{ role: "user", parts: [
        ...(opts.files ?? []).map((f) => ({ inlineData: { mimeType: f.mimeType, data: f.data } })),
        { text: `${opts.instruction}\n\nINPUT (JSON):\n${JSON.stringify(opts.input)}` },
      ] }],
      config: {
        systemInstruction: systemFor(opts),
        responseMimeType: "application/json",
        responseJsonSchema: opts.looseSchema ? stripLimits(z.toJSONSchema(opts.schema)) : z.toJSONSchema(opts.schema),
        temperature: opts.temperature ?? 0.3,
        maxOutputTokens: opts.maxOutputTokens ?? 2048,
        httpOptions: { timeout: opts.timeoutMs ?? 25_000 },
      },
    }));
    const text = res.text ?? "";
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      await logUsage(opts.userId, opts.feature, false, opts.db);
      return { ok: false, reason: "invalid_output" };
    }
    const checked = opts.schema.safeParse(parsed);
    await logUsage(opts.userId, opts.feature, checked.success, opts.db);
    if (!checked.success) return { ok: false, reason: "invalid_output" };
    return { ok: true, data: checked.data, model };
  } catch (e) {
    const status = (e as { status?: number }).status;
    console.error("[gemini]", opts.feature, status ?? "", (e as Error).message?.slice(0, 200));
    await logUsage(opts.userId, opts.feature, false, opts.db);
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

/** Embedding for text a user typed (semantic search): counts toward their hourly AI limit. */
export async function embedForUser(userId: string, text: string, feature: string) {
  if (!ai()) return null;
  if (!(await underRateLimit(userId))) return null;
  const v = await embed(text.slice(0, 200), "RETRIEVAL_QUERY");
  await logUsage(userId, feature, !!v);
  return v;
}

/** Embeddings for several short texts in one call (unit length), or null when AI is unavailable. Never throws. */
export async function embedMany(texts: string[], task: "SEMANTIC_SIMILARITY" | "RETRIEVAL_DOCUMENT" = "SEMANTIC_SIMILARITY"): Promise<number[][] | null> {
  const g = ai();
  if (!g || !texts.length) return null;
  try {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += 100) {
      const res = await g.models.embedContent({
        model: EMBED_MODEL,
        contents: texts.slice(i, i + 100).map((t) => t.slice(0, 2000)),
        config: { outputDimensionality: 768, taskType: task, httpOptions: { timeout: 20_000 } },
      });
      const vs = res.embeddings?.map((e) => e.values ?? []) ?? [];
      if (vs.length !== Math.min(100, texts.length - i)) return null;
      for (const v of vs) { const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1; out.push(v.map((x) => x / n)); }
    }
    return out;
  } catch (e) {
    console.error("[gemini-embed-many]", (e as Error).message?.slice(0, 200));
    return null;
  }
}

export const toPgVector = (v: number[]) => `[${v.join(",")}]`;
export const hashInput = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 32);

/**
 * Free-text answer grounded with Google Search. Used only by admins to find
 * competitions on other websites. Returns the text plus the web sources the
 * model cited, so every candidate can be traced to a real page.
 */
export async function generateGroundedText(opts: { userId: string; feature: string; prompt: string; rateLimit?: number; db?: AiDb }): Promise<
  { ok: true; text: string; sources: { url: string; title: string }[]; model: string } | { ok: false; reason: AiFailure }
> {
  const g = ai();
  if (!g) return { ok: false, reason: "not_configured" };
  if (!(await underRateLimit(opts.userId, opts.rateLimit, undefined, opts.db))) return { ok: false, reason: "rate_limited" };
  try {
    const { value: res, model } = await withModels((model) => g.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
      config: { tools: [{ googleSearch: {} }], temperature: 0.2, maxOutputTokens: 4096, httpOptions: { timeout: 45_000 } },
    }));
    const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = chunks.flatMap((c) => (c.web?.uri ? [{ url: c.web.uri, title: c.web.title ?? "" }] : []));
    await logUsage(opts.userId, opts.feature, true, opts.db);
    return { ok: true, text: res.text ?? "", sources, model };
  } catch (e) {
    const status = (e as { status?: number }).status;
    console.error("[gemini-grounded]", status ?? "", (e as Error).message?.slice(0, 200));
    await logUsage(opts.userId, opts.feature, false, opts.db);
    return { ok: false, reason: status === 429 ? "rate_limited" : "error" };
  }
}
