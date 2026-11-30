"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth";
import type { ActionState } from "@/lib/action";
import { str } from "@/lib/validation";
import { aiConfigured, AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { audit, bankReady, requireReviewer } from "@/lib/question-bank/db";
import { approveVersion, createEditedVersion, generateAndValidate, rejectVersion, retireQuestion } from "@/lib/question-bank/generation-service";
import { decideRecommendation, requestAiRecommendation, runCalibration } from "@/lib/question-bank/calibration-service";
import { validateDistribution } from "@/lib/question-bank/selection";
import { approveAllValidated, autoReady, autoStep, decideScope, type AutoResult } from "@/lib/question-bank/auto-service";
import type { Choice, DraftQuestion } from "@/lib/question-bank/types";

const UUID = /^[0-9a-f-]{36}$/i;
const NOT_READY = "ยังไม่ได้ติดตั้งตารางคลังข้อสอบในฐานข้อมูล (รัน SQL migration ก่อน)";

async function ctx() {
  const { user } = await requireReviewer();
  if (!(await bankReady())) return null;
  return { user, admin: createAdminClient() };
}

function done(paths: string[], message: string): ActionState {
  for (const p of paths) revalidatePath(p);
  return { ok: true, message };
}

/* ------------------------------- generation ------------------------------- */

export async function generateQuestionsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const parsed = z.object({ objective_id: z.coerce.number().int().positive(), difficulty: z.coerce.number().int().min(1).max(5), count: z.coerce.number().int().min(1).max(8) })
    .safeParse({ objective_id: str(fd, "objective_id"), difficulty: str(fd, "difficulty"), count: str(fd, "count") });
  if (!parsed.success) return { error: "เลือกจุดประสงค์ ระดับความยาก และจำนวนข้อ (1-8)" };
  const res = await generateAndValidate(c.admin, c.user.id, { objectiveId: parsed.data.objective_id, difficulty: parsed.data.difficulty, count: parsed.data.count });
  if (!res.ok) return { error: res.error };
  const s = res.summary;
  const reqId = str(fd, "request_id");
  if (UUID.test(reqId)) await c.admin.from("question_generation_requests").update({ status: "done", resolved_at: new Date().toISOString() }).eq("id", reqId).eq("status", "open");
  return done(["/admin/questions", "/admin/questions/bank", "/admin/questions/generate"],
    `สร้าง ${s.created} ข้อ: ผ่านการตรวจรออนุมัติ ${s.validated}, ต้องให้คนตรวจ ${s.needsReview}, ไม่ผ่าน ${s.rejected}${s.approved ? `, อนุมัติอัตโนมัติ ${s.approved}` : ""}${s.reviewNote ? ` (ตรวจด้วย AI ไม่สำเร็จ: ${s.reviewNote} ทุกข้อจึงต้องให้คนตรวจ)` : ""}`);
}

export async function dismissRequestAction(fd: FormData) {
  const c = await ctx();
  const id = str(fd, "id");
  if (!c || !UUID.test(id)) return;
  await c.admin.from("question_generation_requests").update({ status: "dismissed", resolved_at: new Date().toISOString() }).eq("id", id).eq("status", "open");
  await audit(c.admin, c.user.id, "dismiss_generation_request", "question_generation_request", id);
  revalidatePath("/admin/questions/generate");
}

/* ------------------------------- review ------------------------------- */

export async function reviewVersionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  const id = str(fd, "version_id");
  const decision = str(fd, "decision");
  const note = str(fd, "note").slice(0, 1000) || undefined;
  if (!UUID.test(id)) return { error: "ไม่พบข้อสอบ" };
  const err = decision === "approve" ? await approveVersion(c.admin, c.user.id, id, note)
    : decision === "reject" ? await rejectVersion(c.admin, c.user.id, id, note)
    : "คำสั่งไม่ถูกต้อง";
  if (err) return { error: err };
  return done(["/admin/questions", "/admin/questions/bank", `/admin/questions/q/${id}`], decision === "approve" ? "อนุมัติแล้ว ข้อนี้จะใช้ในแบบประเมินครั้งถัดไป" : "ปฏิเสธแล้ว");
}

export async function bulkApproveAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  const ids = fd.getAll("version_ids").map(String).filter((x) => UUID.test(x)).slice(0, 50);
  if (!ids.length) return { error: "เลือกข้ออย่างน้อย 1 ข้อ" };
  let okN = 0;
  const errs: string[] = [];
  for (const id of ids) { const e = await approveVersion(c.admin, c.user.id, id, "อนุมัติแบบกลุ่ม"); if (e) errs.push(e); else okN++; }
  return { ...done(["/admin/questions", "/admin/questions/bank"], `อนุมัติ ${okN} ข้อ${errs.length ? ` (ไม่สำเร็จ ${errs.length} ข้อ: ${[...new Set(errs)].join(", ")})` : ""}`) };
}

export async function retireQuestionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  const qid = str(fd, "question_id");
  if (!UUID.test(qid)) return { error: "ไม่พบข้อสอบ" };
  const err = await retireQuestion(c.admin, c.user.id, qid, str(fd, "note").slice(0, 1000) || undefined);
  if (err) return { error: err };
  return done(["/admin/questions/bank"], "เลิกใช้ข้อนี้แล้ว ผลการประเมินเดิมยังอยู่ครบ");
}

const editSchema = z.object({
  prompt: z.string().trim().min(10, "โจทย์สั้นเกินไป").max(1500),
  code: z.string().max(2000),
  a: z.string().trim().min(1, "กรอกตัวเลือก"), b: z.string().trim().min(1, "กรอกตัวเลือก"), c: z.string().trim().min(1, "กรอกตัวเลือก"), d: z.string().trim().max(400),
  correct_choice: z.enum(["a", "b", "c", "d"]),
  explanation: z.string().trim().min(20, "อธิบายเฉลยอย่างน้อย 20 ตัวอักษร").max(2000),
  difficulty: z.coerce.number().int().min(1).max(5),
});

/** A human edit never overwrites: it creates a new version that must be approved. */
export async function editVersionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  const id = str(fd, "version_id");
  if (!UUID.test(id)) return { error: "ไม่พบข้อสอบ" };
  const p = editSchema.safeParse(Object.fromEntries(["prompt", "code", "a", "b", "c", "d", "correct_choice", "explanation", "difficulty"].map((k) => [k, str(fd, k)])));
  if (!p.success) return { fieldErrors: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const choices: Choice[] = [{ id: "a", text: p.data.a }, { id: "b", text: p.data.b }, { id: "c", text: p.data.c }, ...(p.data.d ? [{ id: "d", text: p.data.d }] : [])];
  if (!choices.some((x) => x.id === p.data.correct_choice)) return { fieldErrors: { correct_choice: "เฉลยต้องเป็นตัวเลือกที่มีข้อความ" } };
  const draft: DraftQuestion = { prompt: p.data.prompt, code: p.data.code.trim() || null, choices, correct_choice: p.data.correct_choice, explanation: p.data.explanation, difficulty: p.data.difficulty, objective_code: "", topics_used: [] };
  const made = await createEditedVersion(c.admin, c.user.id, id, draft, "human");
  if (!made.ok) return { error: made.error };
  revalidatePath("/admin/questions/bank");
  redirect(`/admin/questions/q/${made.versionId}?created=1`);
}

/* ------------------------------- calibration ------------------------------- */

export async function runCalibrationAction(): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  try {
    const s = await runCalibration(c.admin, "manual", c.user.id);
    return done(["/admin/questions", "/admin/questions/calibration"], `วิเคราะห์ ${s.items} ข้อ จากคำตอบ ${s.responses} รายการ: ข้อมูลไม่พอ ${s.tiers.insufficient}, เบื้องต้น ${s.tiers.preliminary}, พร้อมปรับเทียบ ${s.tiers.candidate + s.tiers.reliable} ข้อ, ข้อเสนอใหม่ ${s.new_recommendations}`);
  } catch (e) {
    console.error("[calibration]", (e as Error).message);
    return { error: "วิเคราะห์ไม่สำเร็จ" };
  }
}

export async function aiRecommendationAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  if (!aiConfigured()) return { error: AI_FAILURE_TEXT.not_configured };
  const statsId = Number(str(fd, "stats_id"));
  if (!Number.isInteger(statsId)) return { error: "ไม่พบสถิติ" };
  const err = await requestAiRecommendation(c.admin, c.user.id, statsId);
  if (err) return { error: err };
  return done(["/admin/questions/calibration"], "AI วิเคราะห์แล้ว ข้อเสนออยู่ในรายการด้านล่าง รอคุณตัดสิน");
}

export async function decideRecommendationAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  const id = str(fd, "rec_id");
  if (!UUID.test(id)) return { error: "ไม่พบข้อเสนอ" };
  const approve = str(fd, "decision") === "approve";
  const { data: rec } = await c.admin.from("calibration_recommendations").select("significance").eq("id", id).maybeSingle();
  // Significant changes need a full admin; reviewers may decide minor ones.
  if (approve && rec?.significance === "major" && !(await isAdmin())) return { error: "การเปลี่ยนแปลงสำคัญต้องให้ผู้ดูแลระบบ (admin) อนุมัติ" };
  const err = await decideRecommendation(c.admin, c.user.id, id, approve, str(fd, "note").slice(0, 1000) || undefined);
  if (err) return { error: err };
  return done(["/admin/questions/calibration", "/admin/questions/bank"], approve ? "อนุมัติแล้ว เวอร์ชันใหม่ใช้กับแบบประเมินครั้งถัดไป ผลเดิมไม่เปลี่ยน" : "ปฏิเสธข้อเสนอแล้ว");
}

/* ------------------------------- framework ------------------------------- */

const lines = (s: string) => s.split(/\n|,/).map((x) => x.trim()).filter(Boolean);

export async function createObjectiveAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  if (!(await isAdmin())) return { error: "แก้ไขกรอบสมรรถนะได้เฉพาะผู้ดูแลระบบ" };
  const p = z.object({
    skill_id: z.coerce.number().int().positive("เลือกทักษะ"),
    proficiency_level: z.coerce.number().int().min(1).max(4),
    subskill_code: z.string().regex(/^[a-z0-9_]{2,40}$/, "ใช้ a-z, 0-9, _ (2-40 ตัว)"),
    subskill_name_th: z.string().trim().min(2, "กรอกชื่อทักษะย่อย").max(120),
    code: z.string().regex(/^[A-Za-z0-9_.-]{2,40}$/, "เช่น PY2.LOOP"),
    description_th: z.string().trim().min(5, "อธิบายจุดประสงค์").max(600),
    allowed_topics: z.array(z.string().max(160)).min(1, "ใส่หัวข้อที่อนุญาตอย่างน้อย 1 หัวข้อ").max(30),
    excluded_topics: z.array(z.string().max(160)).max(30),
    forbidden_terms: z.array(z.string().max(60)).max(60),
    supersedes_id: z.coerce.number().int().positive().optional(),
  }).safeParse({
    skill_id: str(fd, "skill_id"), proficiency_level: str(fd, "proficiency_level"), subskill_code: str(fd, "subskill_code"), subskill_name_th: str(fd, "subskill_name_th"),
    code: str(fd, "code"), description_th: str(fd, "description_th"), allowed_topics: lines(str(fd, "allowed_topics")), excluded_topics: lines(str(fd, "excluded_topics")),
    forbidden_terms: str(fd, "forbidden_terms").split("\n").map((x) => x.toLowerCase()).filter((x) => x.trim()), supersedes_id: str(fd, "supersedes_id") || undefined,
  });
  if (!p.success) return { fieldErrors: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const { supersedes_id, ...row } = p.data;
  const { data: prev } = await c.admin.from("learning_objectives").select("version").eq("skill_id", row.skill_id).eq("code", row.code).order("version", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await c.admin.from("learning_objectives").insert({ ...row, version: (prev?.version ?? 0) + 1, supersedes_id: supersedes_id ?? null, created_by: c.user.id }).select("id").single();
  if (error || !data) return { error: error?.code === "23505" ? "มีรหัสนี้อยู่แล้ว" : "บันทึกไม่สำเร็จ" };
  // A new version replaces the old one for future questions; old questions keep their original scope.
  if (supersedes_id) await c.admin.from("learning_objectives").update({ is_active: false }).eq("id", supersedes_id);
  await audit(c.admin, c.user.id, supersedes_id ? "version_objective" : "create_objective", "learning_objective", data.id, { ...row, supersedes_id });
  return done(["/admin/questions/framework", "/admin/questions/generate"], supersedes_id ? "สร้างจุดประสงค์เวอร์ชันใหม่แล้ว" : "เพิ่มจุดประสงค์การเรียนรู้แล้ว");
}

export async function toggleObjectiveAction(fd: FormData) {
  const c = await ctx();
  if (!c || !(await isAdmin())) return;
  const id = Number(str(fd, "id"));
  const active = str(fd, "active") === "1";
  await c.admin.from("learning_objectives").update({ is_active: active }).eq("id", id);
  await audit(c.admin, c.user.id, active ? "activate_objective" : "deactivate_objective", "learning_objective", id);
  revalidatePath("/admin/questions/framework");
}

export async function createBlueprintAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  if (!(await isAdmin())) return { error: "แก้ไข blueprint ได้เฉพาะผู้ดูแลระบบ" };
  const dist = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [String(d), Number(str(fd, `d${d}`) || 0)]));
  const p = z.object({
    skill_id: z.coerce.number().int().positive("เลือกทักษะ"),
    proficiency_level: z.coerce.number().int().min(1).max(4),
    mode: z.enum(["standardized", "practice"]),
    title: z.string().trim().min(3, "ตั้งชื่อ").max(160),
    pass_pct: z.coerce.number().int().min(30).max(100),
    time_limit_minutes: z.coerce.number().int().min(1).max(180).optional(),
    repeat_window_days: z.coerce.number().int().min(0).max(3650),
  }).safeParse({ skill_id: str(fd, "skill_id"), proficiency_level: str(fd, "proficiency_level"), mode: str(fd, "mode"), title: str(fd, "title"), pass_pct: str(fd, "pass_pct") || 70, time_limit_minutes: str(fd, "time_limit_minutes") || undefined, repeat_window_days: str(fd, "repeat_window_days") || 90 });
  if (!p.success) return { fieldErrors: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const total = Object.values(dist).reduce((s, x) => s + x, 0);
  if (total < 3 || total > 60) return { fieldErrors: { d1: "รวมทั้งหมดต้องอยู่ระหว่าง 3-60 ข้อ" } };
  const bad = validateDistribution(dist, total);
  if (bad) return { fieldErrors: { d1: bad } };
  const objectiveIds = fd.getAll("objective_ids").map(Number).filter(Number.isInteger);
  const { data: prev } = await c.admin.from("assessment_blueprints").select("id,version").eq("skill_id", p.data.skill_id).eq("proficiency_level", p.data.proficiency_level).eq("mode", p.data.mode).order("version", { ascending: false }).limit(1).maybeSingle();
  const { data: active } = await c.admin.from("assessment_blueprints").select("id").eq("skill_id", p.data.skill_id).eq("proficiency_level", p.data.proficiency_level).eq("mode", p.data.mode).eq("is_active", true).maybeSingle();
  if (active) await c.admin.from("assessment_blueprints").update({ is_active: false }).eq("id", active.id);
  const { data, error } = await c.admin.from("assessment_blueprints").insert({
    ...p.data, time_limit_minutes: p.data.time_limit_minutes ?? null, total_questions: total, difficulty_distribution: dist, objective_ids: objectiveIds,
    version: (prev?.version ?? 0) + 1, supersedes_id: prev?.id ?? null, created_by: c.user.id,
  }).select("id").single();
  if (error || !data) {
    if (active) await c.admin.from("assessment_blueprints").update({ is_active: true }).eq("id", active.id);
    return { error: "บันทึกไม่สำเร็จ" };
  }
  await audit(c.admin, c.user.id, "create_blueprint", "assessment_blueprint", data.id, { ...p.data, distribution: dist, objectiveIds, replaced: active?.id ?? null });
  return done(["/admin/questions/framework", "/assessments"], `บันทึก blueprint เวอร์ชัน ${(prev?.version ?? 0) + 1} แล้ว${active ? " (เวอร์ชันเดิมถูกเก็บไว้ในประวัติ)" : ""}`);
}

export async function toggleBlueprintAction(fd: FormData) {
  const c = await ctx();
  if (!c || !(await isAdmin())) return;
  const id = Number(str(fd, "id"));
  const active = str(fd, "active") === "1";
  const { error } = await c.admin.from("assessment_blueprints").update({ is_active: active }).eq("id", id);
  if (!error) await audit(c.admin, c.user.id, active ? "activate_blueprint" : "deactivate_blueprint", "assessment_blueprint", id);
  revalidatePath("/admin/questions/framework");
  revalidatePath("/assessments");
}

export async function updateSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  if (!(await isAdmin())) return { error: "แก้การตั้งค่าได้เฉพาะผู้ดูแลระบบ" };
  const p = z.object({
    preliminary_from: z.coerce.number().int().min(5).max(10000),
    candidate_from: z.coerce.number().int().min(5).max(10000),
    reliable_from: z.coerce.number().int().min(5).max(10000),
    min_unique_ratio: z.coerce.number().min(0.1).max(1),
  }).safeParse({ preliminary_from: str(fd, "preliminary_from"), candidate_from: str(fd, "candidate_from"), reliable_from: str(fd, "reliable_from"), min_unique_ratio: str(fd, "min_unique_ratio") });
  if (!p.success) return { error: "ค่าที่กรอกไม่ถูกต้อง" };
  if (!(p.data.preliminary_from <= p.data.candidate_from && p.data.candidate_from <= p.data.reliable_from)) return { error: "เกณฑ์ต้องเรียงจากน้อยไปมาก" };
  const auto = str(fd, "auto_approve_validated") === "on";
  const { error } = await c.admin.from("calibration_settings").update({ ...p.data, insufficient_below: p.data.preliminary_from, auto_approve_validated: auto, updated_by: c.user.id, updated_at: new Date().toISOString() }).eq("id", true);
  if (error) return { error: "บันทึกไม่สำเร็จ" };
  await audit(c.admin, c.user.id, "update_settings", "calibration_settings", "1", { ...p.data, auto_approve_validated: auto });
  return done(["/admin/questions/framework"], "บันทึกการตั้งค่าแล้ว");
}

/* ------------------------------- automatic mode ------------------------------- */

async function adminCtx() {
  const c = await ctx();
  if (!c || !(await isAdmin()) || !(await autoReady())) return null;
  return c;
}

/** One small piece of automatic work; the page calls it repeatedly and shows each message. */
export async function autoStepAction(): Promise<AutoResult> {
  const c = await adminCtx();
  if (!c) return { state: "error", message: "โหมดอัตโนมัติใช้ได้เฉพาะผู้ดูแลระบบ และต้องรัน SQL ก่อน", progressed: false };
  if (!aiConfigured()) return { state: "error", message: AI_FAILURE_TEXT.not_configured, progressed: false };
  const r = await autoStep(c.admin, c.user.id);
  revalidatePath("/admin/questions");
  return r;
}

export async function decideScopeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const c = await adminCtx();
  if (!c) return { error: "แก้ไขกรอบสมรรถนะได้เฉพาะผู้ดูแลระบบ" };
  const skill = str(fd, "skill_id");
  const res = await decideScope(c.admin, c.user.id, skill === "all" ? null : Number(skill) || null, str(fd, "decision") === "approve");
  if ("error" in res) return { error: res.error };
  return done(["/admin/questions", "/admin/questions/framework"], str(fd, "decision") === "approve" ? `อนุมัติขอบเขต ${res.count} หัวข้อแล้ว กดให้ AI เริ่มทำงานเพื่อออกข้อสอบ` : `ไม่ใช้ขอบเขต ${res.count} หัวข้อ`);
}

export async function approveAllValidatedAction(): Promise<ActionState> {
  const c = await ctx();
  if (!c) return { error: NOT_READY };
  const n = await approveAllValidated(c.admin, c.user.id);
  return done(["/admin/questions", "/admin/questions/bank"], `อนุมัติ ${n} ข้อแล้ว นักเรียนใช้ได้ทันที`);
}
