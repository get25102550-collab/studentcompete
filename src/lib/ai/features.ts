import "server-only";
import { createClient } from "@/lib/supabase/server";
import { generateStructured, hashInput, type AiFailure } from "./gemini";
import { getLocale } from "@/lib/i18n/server";
import { levelEstimateSchema, profileInsightSchema, resultExplanationSchema, matchExplanationSchema, taskBreakdownSchema, pathTipsSchema } from "./schemas";
import type { z } from "zod";

type Saved<T> = { ok: true; data: T; cached: boolean } | { ok: false; reason: AiFailure };

async function insightHash(input: unknown) {
  const language = await getLocale();
  return hashInput(language === "en" ? { input, language } : input);
}

/** A cached insight that still matches `input`, or null. Never calls the AI. */
async function readCachedInsight<S extends z.ZodType>(userId: string, kind: string, subject: string, input: unknown, schema: S): Promise<z.infer<S> | null> {
  const supabase = await createClient();
  const h = await insightHash(input);
  const { data } = await supabase.from("ai_insights").select("output,input_hash").eq("user_id", userId).eq("kind", kind).eq("subject_id", subject).maybeSingle();
  if (!data || data.input_hash !== h) return null;
  const ok = schema.safeParse(data.output);
  return ok.success ? ok.data : null;
}

/** Generate (or reuse) an insight. Results are cached per user/kind/subject and input hash. */
async function cachedInsight<S extends z.ZodType>(userId: string, kind: string, subject: string, input: unknown, instruction: string, schema: S, force = false): Promise<Saved<z.infer<S>>> {
  const supabase = await createClient();
  const language = await getLocale();
  // Include the language so switching languages produces a fresh answer.
  const h = hashInput(language === "en" ? { input, language } : input);
  if (!force) {
    const { data } = await supabase.from("ai_insights").select("output,input_hash").eq("user_id", userId).eq("kind", kind).eq("subject_id", subject).maybeSingle();
    if (data && data.input_hash === h) {
      const ok = schema.safeParse(data.output);
      if (ok.success) return { ok: true, data: ok.data, cached: true };
    }
  }
  const res = await generateStructured({ userId, feature: kind, instruction, input, schema, language });
  if (!res.ok) return res;
  await supabase.from("ai_insights").upsert(
    { user_id: userId, kind, subject_id: subject, input_hash: h, output: res.data as never, model: res.model, created_at: new Date().toISOString() },
    { onConflict: "user_id,kind,subject_id" },
  );
  return { ok: true, data: res.data, cached: false };
}

export function profileInsight(userId: string, input: unknown, force = false) {
  return cachedInsight(userId, "profile_analysis", "", input,
    "วิเคราะห์โปรไฟล์นักเรียนนี้: สรุปภาพรวม จุดแข็งที่มีหลักฐานจากผลประเมิน (ถ้ามี) ด้านที่ควรโฟกัส และขั้นตอนถัดไปที่ทำได้จริงบนแพลตฟอร์ม (ทำแบบประเมิน เพิ่มหลักฐาน ตามเส้นทางการเรียนรู้ หาการแข่งขัน) ถ้ายังไม่มีผลประเมิน ให้บอกตรง ๆ ว่ายังสรุปจุดแข็งไม่ได้",
    profileInsightSchema, force);
}

export function explainResult(userId: string, resultId: string, input: unknown) {
  return cachedInsight(userId, "result_explanation", resultId, input,
    "อธิบายผลประเมินทักษะนี้ให้นักเรียนเข้าใจ: สิ่งที่ทำได้ตอนนี้ (อิงคำอธิบายระดับใน rubric) สิ่งที่ยังขาดเพื่อไประดับถัดไป และขั้นตอนถัดไป 2–4 ข้อ ห้ามเปลี่ยนระดับที่ระบบให้",
    resultExplanationSchema);
}

export function explainMatch(userId: string, competitionId: string, input: unknown) {
  return cachedInsight(userId, "competition_match", competitionId, input,
    "อธิบายว่าทำไมการแข่งขันนี้จึงอยู่ในหมวดคำแนะนำที่ระบบกำหนด (ห้ามเปลี่ยนหมวด) โดยอิงทักษะ ความสนใจ และความพร้อม และบอกสิ่งที่ควรเตรียม 2–4 ข้อ ห้ามแต่งข้อมูลการแข่งขันที่ไม่มีใน INPUT",
    matchExplanationSchema);
}

export function pathTips(userId: string, pathId: string, input: unknown) {
  return cachedInsight(userId, "path_tips", pathId, input,
    "ให้เคล็ดลับการเรียนสั้น ๆ 3–5 ข้อสำหรับเส้นทางการเรียนรู้นี้ ให้เหมาะกับระดับการศึกษาของนักเรียน ห้ามแนะนำแหล่งเรียนรู้ที่ไม่มีใน INPUT",
    pathTipsSchema);
}

export function suggestTasks(userId: string, teamId: string, input: unknown) {
  return getLocale().then((language) => generateStructured({
    userId, feature: "workspace_tasks", schema: taskBreakdownSchema, input, language,
    instruction: "เสนอการแบ่งงานสำหรับทีมแข่งขันนี้ 5–8 งาน ตามภาพรวมโครงการและหมุดหมายที่มี เป็นงานที่ทำได้จริงและวัดผลได้ ห้ามแต่งกติกาการแข่งขัน",
  })).then((r) => (r.ok ? { ok: true as const, data: r.data, teamId } : r));
}

/**
 * Estimate a level from portfolio evidence when the student has no assessment
 * result yet. Shown as an estimate only; it never becomes an assessment result.
 * Cached until the evidence changes.
 */
export function estimateLevel(userId: string, skillId: number, input: unknown) {
  return cachedInsight(userId, "level_estimate", String(skillId), input,
    "ประมาณระดับทักษะนี้ (1-3) จากหลักฐานใน portfolio เทียบกับคำอธิบายระดับใน rubric เท่านั้น ใช้เฉพาะสิ่งที่หลักฐานแสดงจริง ถ้าหลักฐานน้อยหรือไม่เกี่ยวกับทักษะโดยตรง ให้ estimated_level = 0 ห้ามให้ระดับ 4 (ต้องมีงานปฏิบัติที่ผ่านการตรวจ) confidence บอกว่าหลักฐานชัดแค่ไหน reasoning อธิบายสั้น ๆ ว่าหลักฐานชิ้นไหนบอกอะไร to_confirm บอกว่าควรทำแบบประเมินหรือหลักฐานอะไรเพิ่มเพื่อยืนยันระดับ",
    levelEstimateSchema);
}

/** The cached level estimate for this evidence, without calling the AI. */
export function cachedLevelEstimate(userId: string, skillId: number, input: unknown) {
  return readCachedInsight(userId, "level_estimate", String(skillId), input, levelEstimateSchema);
}
