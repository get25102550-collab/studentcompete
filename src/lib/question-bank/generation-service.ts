import "server-only";
import type { Json } from "@/lib/database.types";
type JsonValue = NonNullable<Json>;
import { embedMany, toPgVector, AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { generateQuestionsAi, reviewQuestionsAi } from "./ai";
import { audit, getObjective, getSettings, levelDescriptor, type Admin } from "./db";
import { combineValidation, contentHash, deterministicChecks, type AiReview } from "./validation";
import type { DraftQuestion, Objective, StageResult } from "./types";

export type GenerationSummary = { created: number; validated: number; needsReview: number; rejected: number; approved: number; model: string | null; reviewModel: string | null; reviewNote?: string };

const SEMANTIC_DUP = 0.93;

/**
 * QuestionGenerationService + QuestionValidationService.
 * Generates questions for one objective/difficulty, runs every validation stage
 * and stores each question as a draft version with its validation record.
 * Nothing becomes visible to students here unless the settings explicitly allow
 * auto-approval of questions that passed every stage.
 */
export async function generateAndValidate(admin: Admin, actorId: string, req: { objectiveId: number; difficulty?: number; count?: number; plan?: number[] }): Promise<{ ok: true; summary: GenerationSummary } | { ok: false; error: string }> {
  // plan: difficulty of each question; the manual form asks for one difficulty × count.
  const plan = req.plan?.length ? req.plan : Array.from({ length: req.count ?? 0 }, () => req.difficulty ?? 1);
  if (!plan.length || plan.length > 8) return { ok: false, error: "เลือกจุดประสงค์ ระดับความยาก และจำนวนข้อ (1-8)" };
  const objective = await getObjective(admin, req.objectiveId);
  if (!objective || (objective as Objective & { is_active?: boolean }).is_active === false) return { ok: false, error: "ไม่พบจุดประสงค์การเรียนรู้ที่ใช้งานอยู่" };
  const { data: skill } = await admin.from("skills").select("id,name_th,name_en,domain_id,skill_domains(name_th)").eq("id", objective.skill_id).single();
  if (!skill) return { ok: false, error: "ไม่พบทักษะ" };
  const descriptor = await levelDescriptor(admin, objective.skill_id, objective.proficiency_level);
  const existing = await existingPrompts(admin, objective.skill_id);

  const spec = {
    skill: { id: skill.id, name_th: skill.name_th, name_en: skill.name_en, domain_th: (skill.skill_domains as unknown as { name_th: string } | null)?.name_th ?? "" },
    level: objective.proficiency_level,
    levelDescriptor: descriptor,
    objective,
  };
  const gen = await generateQuestionsAi(actorId, { ...spec, plan, avoid: existing.map((e) => e.prompt) });
  if (!gen.ok) return { ok: false, error: AI_FAILURE_TEXT[gen.reason] };
  const drafts = gen.data;

  const review = await reviewQuestionsAi(actorId, spec, drafts);
  const reviews: (AiReview | null)[] = review.ok ? review.data : drafts.map(() => null);

  // Semantic duplicates (embeddings), best effort.
  const vectors = await embedMany(drafts.map((d) => `${d.prompt}\n${d.code ?? ""}`));
  const settings = await getSettings(admin);
  const summary: GenerationSummary = { created: 0, validated: 0, needsReview: 0, rejected: 0, approved: 0, model: gen.model, reviewModel: review.ok ? review.model : null, reviewNote: review.ok ? undefined : AI_FAILURE_TEXT[review.reason] };

  for (let i = 0; i < drafts.length; i++) {
    const q = drafts[i];
    // A question may come back in any order; it must have one of the planned difficulties.
    const wanted = plan.includes(q.difficulty) ? q.difficulty : plan[i] ?? plan[0];
    const det = deterministicChecks(q, { objective, requested: { skill_id: objective.skill_id, proficiency_level: objective.proficiency_level, difficulty: wanted }, existing, batch: drafts });
    const v = vectors?.[i];
    if (v) {
      const { data: near } = await admin.rpc("nearest_question_embeddings", { p_skill: objective.skill_id, p_embedding: toPgVector(v), p_limit: 1 });
      const top = near?.[0];
      if (top && top.similarity >= SEMANTIC_DUP) {
        const dup = det.find((s) => s.stage === "duplicate")!;
        if (dup.ok) Object.assign(dup, { ok: false, severity: "reject", detail: `ความหมายคล้ายข้อเดิม ${Math.round(top.similarity * 100)}%: "${top.prompt.slice(0, 80)}"` });
      }
    }
    const { stages, status } = combineValidation(det, q, reviews[i]);
    const stored = await storeVersion(admin, actorId, { objective, draft: q, stages, status, model: gen.model, reviewModel: review.ok ? review.model : null, embedding: v ?? null, autoApprove: settings.auto_approve_validated });
    if (!stored) continue;
    summary.created++;
    if (stored === "approved") summary.approved++;
    else if (status === "validated") summary.validated++;
    else if (status === "needs_review") summary.needsReview++;
    else summary.rejected++;
    existing.push({ id: "new", prompt: `${q.prompt}${q.code ?? ""}`, hash: contentHash(q) });
  }
  await audit(admin, actorId, "generate_questions", "learning_objective", objective.id, { plan, requested: plan.length, ...summary });
  return { ok: true, summary };
}

async function existingPrompts(admin: Admin, skillId: number) {
  const { data: bank } = await admin.from("question_bank").select("id").eq("skill_id", skillId);
  const ids = (bank ?? []).map((b) => b.id);
  if (!ids.length) return [];
  const out: { id: string; prompt: string; hash: string }[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await admin.from("question_versions").select("id,prompt,code,content_hash,status").in("question_id", ids.slice(i, i + 100)).neq("status", "rejected");
    for (const v of data ?? []) out.push({ id: v.id, prompt: `${v.prompt}${v.code ?? ""}`, hash: v.content_hash });
  }
  return out;
}

/** Store a new question (or a new version of an existing one). Returns the final status, or null on failure. */
export async function storeVersion(admin: Admin, actorId: string | null, o: {
  objective: Objective; draft: DraftQuestion; stages: StageResult[]; status: "validated" | "needs_review" | "rejected";
  model: string | null; reviewModel: string | null; embedding: number[] | null; autoApprove?: boolean;
  questionId?: string; parentVersionId?: string; source?: "ai" | "human" | "calibration";
}): Promise<string | null> {
  let questionId = o.questionId;
  let version = 1;
  if (!questionId) {
    const { data, error } = await admin.from("question_bank").insert({ skill_id: o.objective.skill_id, objective_id: o.objective.id, proficiency_level: o.objective.proficiency_level }).select("id").single();
    if (error || !data) { console.error("[bank] insert", error?.message); return null; }
    questionId = data.id;
  } else {
    const { data } = await admin.from("question_versions").select("version").eq("question_id", questionId).order("version", { ascending: false }).limit(1).maybeSingle();
    version = (data?.version ?? 0) + 1;
  }
  const finalStatus = o.status === "validated" && o.autoApprove && !o.parentVersionId ? "approved" : o.status;
  const { data: v, error } = await admin.from("question_versions").insert({
    question_id: questionId,
    version,
    prompt: o.draft.prompt.trim(),
    code: o.draft.code?.trim() || null,
    choices: o.draft.choices as unknown as JsonValue,
    correct_choice: o.draft.correct_choice,
    explanation: o.draft.explanation.trim(),
    distractor_rationale: (o.draft.distractor_rationale ?? null) as JsonValue,
    difficulty: o.draft.difficulty,
    status: finalStatus,
    validation: { stages: o.stages, review_model: o.reviewModel, validated_at: new Date().toISOString(), auto_approved: finalStatus === "approved" } as unknown as JsonValue,
    source: o.source ?? "ai",
    generation_model: o.model,
    parent_version_id: o.parentVersionId ?? null,
    content_hash: contentHash(o.draft),
    embedding: o.embedding ? toPgVector(o.embedding) : null,
    created_by: actorId,
  }).select("id").single();
  if (error || !v) { console.error("[bank] version", error?.message); return null; }
  if (finalStatus === "approved") {
    await admin.from("question_bank").update({ current_version_id: v.id }).eq("id", questionId);
    await audit(admin, null, "auto_approve", "question_version", v.id, { reason: "passed every validation stage; auto-approve is on" });
  }
  return finalStatus;
}

/**
 * Approve a version for production. Only versions that are not rejected may be
 * approved. The previous current version becomes "superseded" (kept forever).
 */
export async function approveVersion(admin: Admin, actorId: string, versionId: string, note?: string): Promise<string | null> {
  const { data: v } = await admin.from("question_versions").select("id,question_id,status,validation").eq("id", versionId).maybeSingle();
  if (!v) return "ไม่พบข้อสอบ";
  if (!["validated", "needs_review"].includes(v.status)) return "อนุมัติได้เฉพาะข้อที่ผ่านการตรวจหรือรอคนตรวจ";
  const stages = ((v.validation as { stages?: StageResult[] })?.stages ?? []);
  if (stages.some((s) => s.severity === "reject")) return "ข้อนี้ไม่ผ่านการตรวจขั้นที่ห้ามเผยแพร่";
  const { data: bank } = await admin.from("question_bank").select("current_version_id,is_retired").eq("id", v.question_id).single();
  if (bank?.is_retired) return "ข้อนี้ถูกเลิกใช้แล้ว";
  const now = new Date().toISOString();
  const { error } = await admin.from("question_versions").update({ status: "approved", reviewed_by: actorId, reviewed_at: now, review_note: note ?? null }).eq("id", versionId).in("status", ["validated", "needs_review"]);
  if (error) return "อนุมัติไม่สำเร็จ";
  if (bank?.current_version_id && bank.current_version_id !== versionId) {
    await admin.from("question_versions").update({ status: "superseded" }).eq("id", bank.current_version_id).eq("status", "approved");
  }
  await admin.from("question_bank").update({ current_version_id: versionId }).eq("id", v.question_id);
  await audit(admin, actorId, "approve_version", "question_version", versionId, { previous: bank?.current_version_id ?? null, note });
  return null;
}

export async function rejectVersion(admin: Admin, actorId: string, versionId: string, note?: string): Promise<string | null> {
  const { data, error } = await admin.from("question_versions").update({ status: "rejected", reviewed_by: actorId, reviewed_at: new Date().toISOString(), review_note: note ?? null })
    .eq("id", versionId).in("status", ["draft", "validated", "needs_review"]).select("id");
  if (error || !data?.length) return "ปฏิเสธได้เฉพาะข้อที่ยังไม่เผยแพร่";
  await audit(admin, actorId, "reject_version", "question_version", versionId, { note });
  return null;
}

/** Retire a question: it leaves the pool for future assessments; history stays. */
export async function retireQuestion(admin: Admin, actorId: string, questionId: string, note?: string): Promise<string | null> {
  const { data: bank } = await admin.from("question_bank").select("id,current_version_id,is_retired").eq("id", questionId).maybeSingle();
  if (!bank || bank.is_retired) return "ไม่พบข้อสอบหรือเลิกใช้ไปแล้ว";
  await admin.from("question_bank").update({ is_retired: true }).eq("id", questionId);
  if (bank.current_version_id) await admin.from("question_versions").update({ status: "retired", review_note: note ?? null, reviewed_by: actorId, reviewed_at: new Date().toISOString() }).eq("id", bank.current_version_id).eq("status", "approved");
  await audit(admin, actorId, "retire_question", "question", questionId, { note });
  return null;
}

/**
 * A human edit creates a NEW version (never overwrites). It is re-validated
 * (deterministic + AI review when available) and waits for approval.
 */
export async function createEditedVersion(admin: Admin, actorId: string, versionId: string, draft: DraftQuestion, source: "ai" | "human" | "calibration" = "human", model: string | null = null): Promise<{ ok: true; versionId: string; status: string } | { ok: false; error: string }> {
  const { data: base } = await admin.from("question_versions").select("id,question_id").eq("id", versionId).maybeSingle();
  if (!base) return { ok: false, error: "ไม่พบข้อสอบ" };
  const { data: bank } = await admin.from("question_bank").select("objective_id,skill_id,proficiency_level").eq("id", base.question_id).single();
  const objective = bank ? await getObjective(admin, bank.objective_id) : null;
  if (!objective) return { ok: false, error: "ไม่พบจุดประสงค์การเรียนรู้" };
  const existing = (await existingPrompts(admin, objective.skill_id)).filter((e) => e.id !== versionId);
  // Versions of the same question may resemble each other: compare only with other questions.
  const { data: siblings } = await admin.from("question_versions").select("id").eq("question_id", base.question_id);
  const siblingIds = new Set((siblings ?? []).map((s) => s.id));
  const others = existing.filter((e) => !siblingIds.has(e.id));
  const det = deterministicChecks({ ...draft, objective_code: objective.code }, { objective, requested: { skill_id: objective.skill_id, proficiency_level: objective.proficiency_level, difficulty: draft.difficulty }, existing: others, batch: [] });
  const descriptor = await levelDescriptor(admin, objective.skill_id, objective.proficiency_level);
  const { data: skill } = await admin.from("skills").select("id,name_th,name_en").eq("id", objective.skill_id).single();
  const review = await reviewQuestionsAi(actorId, { skill: { id: objective.skill_id, name_th: skill?.name_th ?? "", name_en: skill?.name_en ?? "", domain_th: "" }, level: objective.proficiency_level, levelDescriptor: descriptor, objective }, [draft]);
  const { stages, status } = combineValidation(det, draft, review.ok ? review.data[0] : null);
  // A revision always needs a human decision, even if every stage passed.
  const finalStatus = status === "rejected" ? "rejected" : status;
  const stored = await storeVersion(admin, actorId, { objective, draft, stages, status: finalStatus, model, reviewModel: review.ok ? review.model : null, embedding: null, questionId: base.question_id, parentVersionId: versionId, source });
  if (!stored) return { ok: false, error: "บันทึกเวอร์ชันใหม่ไม่สำเร็จ" };
  const { data: newest } = await admin.from("question_versions").select("id").eq("question_id", base.question_id).order("version", { ascending: false }).limit(1).single();
  await audit(admin, actorId, "create_version", "question_version", newest!.id, { parent: versionId, source, status: stored });
  return { ok: true, versionId: newest!.id, status: stored };
}
