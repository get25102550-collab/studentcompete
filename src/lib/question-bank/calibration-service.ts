import "server-only";
import type { Json } from "@/lib/database.types";
type JsonValue = NonNullable<Json>;
import { AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { analyzeQuestionAi, toDraft } from "./ai";
import { audit, getObjective, getSettings, levelDescriptor, type Admin } from "./db";
import { approveVersion, createEditedVersion, retireQuestion } from "./generation-service";
import { computeItemStats, ruleRecommendation, ACTION_LABELS, type ResponseRow, type RuleAction } from "./stats";
import type { Choice, DraftQuestion } from "./types";

/* ------------------------------------------------------------------ */
/* QuestionAnalyticsService: deterministic statistics for every item   */
/* ------------------------------------------------------------------ */

type RespRow = { attempt_id: string; user_id: string; question_version_id: string; mode: string; selected_choice: string | null; is_correct: boolean; skipped: boolean; response_ms: number | null; exposure_number: number };

async function allResponses(admin: Admin) {
  const out: RespRow[] = [];
  for (let from = 0; from < 500_000; from += 1000) {
    const { data, error } = await admin.from("question_responses").select("attempt_id,user_id,question_version_id,mode,selected_choice,is_correct,skipped,response_ms,exposure_number").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as RespRow[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function runCalibration(admin: Admin, trigger: "manual" | "scheduled", actorId: string | null) {
  const settings = await getSettings(admin);
  const { data: run, error } = await admin.from("calibration_runs").insert({ trigger, triggered_by: actorId, settings: settings as unknown as JsonValue }).select("id").single();
  if (error || !run) throw new Error("Could not start calibration run");
  try {
    const rows = await allResponses(admin);
    // Attempt-level facts: completion, student's level at start, total score for rest-score.
    const attemptIds = [...new Set(rows.map((r) => r.attempt_id))];
    const attempts = new Map<string, { status: string; level: number | null }>();
    for (let i = 0; i < attemptIds.length; i += 100) {
      const { data } = await admin.from("bank_attempts").select("id,status,student_level_at_start").in("id", attemptIds.slice(i, i + 100));
      for (const a of data ?? []) attempts.set(a.id, { status: a.status, level: a.student_level_at_start });
    }
    const perAttempt = new Map<string, { n: number; c: number }>();
    for (const r of rows) { const g = perAttempt.get(r.attempt_id) ?? { n: 0, c: 0 }; g.n++; if (r.is_correct) g.c++; perAttempt.set(r.attempt_id, g); }

    const groups = new Map<string, ResponseRow[]>();
    for (const r of rows) {
      const key = `${r.question_version_id}|${r.mode}`;
      const g = perAttempt.get(r.attempt_id)!;
      const a = attempts.get(r.attempt_id);
      const list = groups.get(key) ?? [];
      list.push({
        userId: r.user_id, attemptId: r.attempt_id, selected: r.selected_choice, correct: r.is_correct, skipped: r.skipped, responseMs: r.response_ms,
        exposure: r.exposure_number, attemptCompleted: a?.status === "completed", studentLevel: a?.level ?? null,
        // Practice attempts adapt difficulty, so their totals are not comparable: no rest score there.
        restScore: r.mode === "standardized" && g.n > 1 ? (g.c - (r.is_correct ? 1 : 0)) / (g.n - 1) : null,
      });
      groups.set(key, list);
    }

    const versionIds = [...new Set(rows.map((r) => r.question_version_id))];
    const versions = new Map<string, { choices: Choice[]; correct_choice: string; difficulty: number }>();
    for (let i = 0; i < versionIds.length; i += 100) {
      const { data } = await admin.from("question_versions").select("id,choices,correct_choice,difficulty").in("id", versionIds.slice(i, i + 100));
      for (const v of data ?? []) versions.set(v.id, { choices: v.choices as Choice[], correct_choice: v.correct_choice, difficulty: v.difficulty });
    }
    const { data: openRecs } = await admin.from("calibration_recommendations").select("question_version_id").eq("status", "open");
    const hasOpen = new Set((openRecs ?? []).map((r) => r.question_version_id));

    const tiers: Record<string, number> = { insufficient: 0, preliminary: 0, candidate: 0, reliable: 0 };
    let recs = 0;
    for (const [key, list] of groups) {
      const [versionId, mode] = key.split("|");
      const v = versions.get(versionId);
      if (!v) continue;
      const s = computeItemStats(list, v.choices.map((c) => c.id), v.correct_choice, v.difficulty, settings);
      tiers[s.sample_tier]++;
      const { data: statRow } = await admin.from("question_performance_statistics").insert({
        run_id: run.id, question_version_id: versionId, mode, ...s, distractors: s.distractors as unknown as JsonValue, student_levels: s.student_levels as unknown as JsonValue,
      }).select("id").single();
      // Calibration never starts before the configured threshold (candidate tier).
      const rule = mode === "standardized" ? ruleRecommendation(s, v.difficulty) : null;
      if (rule && statRow && !hasOpen.has(versionId)) {
        await admin.from("calibration_recommendations").insert({
          run_id: run.id, stats_id: statRow.id, question_version_id: versionId, action: rule.action, origin: "rule",
          significance: rule.action === "adjust_difficulty" ? "minor" : "major", rationale: rule.rationale,
          evidence: { flags: s.flags, difficulty_index: s.difficulty_index, point_biserial: s.point_biserial, valid_responses: s.valid_responses, unique_students: s.unique_students, tier: s.sample_tier } as JsonValue,
          proposed_difficulty: rule.proposedDifficulty ?? null,
        });
        hasOpen.add(versionId);
        recs++;
      }
    }
    const summary = { items: groups.size, responses: rows.length, tiers, new_recommendations: recs };
    await admin.from("calibration_runs").update({ status: "completed", finished_at: new Date().toISOString(), summary: summary as JsonValue }).eq("id", run.id);
    await audit(admin, actorId, "calibration_run", "calibration_run", run.id, { trigger, ...summary });
    return summary;
  } catch (e) {
    await admin.from("calibration_runs").update({ status: "failed", finished_at: new Date().toISOString(), error: (e as Error).message.slice(0, 500) }).eq("id", run.id);
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/* CalibrationService: AI recommendation on top of computed statistics */
/* ------------------------------------------------------------------ */

export async function requestAiRecommendation(admin: Admin, actorId: string, statsId: number): Promise<string | null> {
  const { data: s } = await admin.from("question_performance_statistics").select("*").eq("id", statsId).maybeSingle();
  if (!s) return "ไม่พบสถิติ";
  if (s.sample_tier === "insufficient" || s.sample_tier === "preliminary") return "ข้อมูลยังไม่ถึงเกณฑ์ปรับเทียบ (ต้องมีนักเรียนต่างคนอย่างน้อยเท่าเกณฑ์ \"พร้อมพิจารณาปรับเทียบ\")";
  // Cache: one AI analysis per statistics snapshot.
  const { data: existing } = await admin.from("calibration_recommendations").select("id").eq("stats_id", statsId).eq("origin", "ai").limit(1);
  if (existing?.length) return "วิเคราะห์ด้วย AI จากสถิติชุดนี้ไปแล้ว";
  const { data: v } = await admin.from("question_versions").select("*").eq("id", s.question_version_id).single();
  const { data: bank } = await admin.from("question_bank").select("objective_id,proficiency_level,skill_id").eq("id", v!.question_id).single();
  const objective = await getObjective(admin, bank!.objective_id);
  if (!v || !objective) return "ไม่พบข้อสอบ";
  const rule = ruleRecommendation({ sample_tier: s.sample_tier as never, flags: s.flags as never, difficulty_index: s.difficulty_index }, v.difficulty);
  const res = await analyzeQuestionAi(actorId, {
    question: { prompt: v.prompt, code: v.code, choices: v.choices as Choice[], correct_choice: v.correct_choice, explanation: v.explanation, difficulty: v.difficulty },
    objective, level: bank!.proficiency_level, levelDescriptor: await levelDescriptor(admin, bank!.skill_id, bank!.proficiency_level),
    stats: {
      mode: s.mode, valid_responses: s.valid_responses, unique_students: s.unique_students, total_responses: s.total_responses, skipped: s.skipped,
      difficulty_index: s.difficulty_index, point_biserial: s.point_biserial, upper_lower_index: s.upper_lower_index,
      median_ms: s.median_ms, p25_ms: s.p25_ms, p75_ms: s.p75_ms, distractors: s.distractors, student_levels: s.student_levels,
      flags: s.flags, sample_tier: s.sample_tier, limitations: s.limitations,
    },
    ruleSuggestion: rule ? `${ACTION_LABELS[rule.action]}: ${rule.rationale}` : null,
  });
  if (!res.ok) return AI_FAILURE_TEXT[res.reason];
  const a = res.data;
  let proposedVersionId: string | null = null;
  let note = "";
  if (a.revised_question && ["rewrite_wording", "improve_choices", "fix_answer_key", "replace"].includes(a.action)) {
    const draft: DraftQuestion = { ...toDraft(a.revised_question), objective_code: objective.code, difficulty: a.revised_question.difficulty };
    const made = await createEditedVersion(admin, actorId, v.id, draft, "calibration", res.model);
    if (made.ok) { proposedVersionId = made.versionId; if (made.status === "rejected") note = " (ฉบับปรับปรุงที่ AI เสนอไม่ผ่านการตรวจ ต้องแก้เอง)"; }
    else note = ` (สร้างฉบับปรับปรุงไม่สำเร็จ: ${made.error})`;
  }
  await admin.from("calibration_recommendations").insert({
    stats_id: statsId, run_id: s.run_id, question_version_id: v.id, action: a.action, origin: "ai",
    significance: a.action === "keep" || a.action === "adjust_difficulty" ? "minor" : "major",
    rationale: `${a.rationale}${note}`,
    evidence: { likely_causes: a.likely_causes, evidence_limitations: a.evidence_limitations, flags: s.flags, difficulty_index: s.difficulty_index, point_biserial: s.point_biserial, unique_students: s.unique_students } as JsonValue,
    ai_model: res.model, proposed_version_id: proposedVersionId, proposed_difficulty: a.proposed_difficulty,
  });
  await audit(admin, actorId, "ai_recommendation", "question_version", v.id, { stats_id: statsId, action: a.action, proposed_version_id: proposedVersionId });
  return null;
}

/* ------------------------------------------------------------------ */
/* CalibrationApprovalService                                          */
/* ------------------------------------------------------------------ */

export async function decideRecommendation(admin: Admin, actorId: string, recId: string, approve: boolean, note?: string): Promise<string | null> {
  const { data: rec } = await admin.from("calibration_recommendations").select("*").eq("id", recId).maybeSingle();
  if (!rec || rec.status !== "open") return "ข้อเสนอนี้ถูกตัดสินไปแล้ว";
  let published: string | null = null;
  if (approve) {
    const action = rec.action as RuleAction;
    const { data: v } = await admin.from("question_versions").select("*").eq("id", rec.question_version_id).single();
    if (!v) return "ไม่พบข้อสอบ";
    if (action === "adjust_difficulty") {
      if (!rec.proposed_difficulty || rec.proposed_difficulty === v.difficulty) return "ข้อเสนอนี้ไม่ได้ระบุระดับความยากใหม่";
      const draft: DraftQuestion = { prompt: v.prompt, code: v.code, choices: v.choices as Choice[], correct_choice: v.correct_choice, explanation: v.explanation, distractor_rationale: v.distractor_rationale as Record<string, string> | null, difficulty: rec.proposed_difficulty, objective_code: "", topics_used: [] };
      const made = await createEditedVersion(admin, actorId, v.id, draft, "calibration");
      if (!made.ok) return made.error;
      const err = await approveVersion(admin, actorId, made.versionId, `ปรับความยากจาก D${v.difficulty} เป็น D${rec.proposed_difficulty} ตามข้อเสนอการปรับเทียบ`);
      if (err) return err;
      published = made.versionId;
    } else if (["rewrite_wording", "improve_choices", "fix_answer_key", "replace"].includes(action)) {
      if (!rec.proposed_version_id) return "ยังไม่มีฉบับปรับปรุง ให้แก้ข้อสอบเองในหน้าข้อสอบ หรือขอข้อเสนอจาก AI ก่อน";
      const err = await approveVersion(admin, actorId, rec.proposed_version_id, note);
      if (err) return err;
      published = rec.proposed_version_id;
    } else if (action === "retire") {
      const err = await retireQuestion(admin, actorId, v.question_id, note ?? rec.rationale);
      if (err) return err;
    }
    // keep / expert_review: approving records the decision; nothing in the bank changes.
  } else if (rec.proposed_version_id) {
    await admin.from("question_versions").update({ status: "rejected", reviewed_by: actorId, reviewed_at: new Date().toISOString(), review_note: note ?? "ข้อเสนอปรับเทียบถูกปฏิเสธ" }).eq("id", rec.proposed_version_id).in("status", ["draft", "validated", "needs_review"]);
  }
  await admin.from("calibration_recommendations").update({ status: approve ? "approved" : "rejected", decided_at: new Date().toISOString() }).eq("id", recId);
  // Other open proposals for the same version are now stale.
  if (approve && published) await admin.from("calibration_recommendations").update({ status: "superseded", decided_at: new Date().toISOString() }).eq("question_version_id", rec.question_version_id).eq("status", "open");
  await admin.from("calibration_approvals").insert({ recommendation_id: recId, reviewer_id: actorId, decision: approve ? "approved" : "rejected", note: note ?? null, published_version_id: published });
  await audit(admin, actorId, approve ? "approve_recommendation" : "reject_recommendation", "calibration_recommendation", recId, { action: rec.action, published_version_id: published, note });
  return null;
}

/* ------------------------------------------------------------------ */
/* Competency-level monitoring (deterministic, aggregates only)         */
/* ------------------------------------------------------------------ */

export type ObjectiveCoverage = {
  objectiveId: number; code: string; subskill: string; skillId: number; level: number;
  approvedByDifficulty: number[]; pending: number; uniqueStudents: number; accuracy: number | null; notes: string[];
};

export async function frameworkCoverage(admin: Admin, minStudents: number): Promise<ObjectiveCoverage[]> {
  const { data: objs } = await admin.from("learning_objectives").select("id,code,subskill_name_th,skill_id,proficiency_level").eq("is_active", true).order("skill_id").order("proficiency_level").order("code");
  const { data: bank } = await admin.from("question_bank").select("id,objective_id,current_version_id,is_retired");
  const { data: versions } = await admin.from("question_versions").select("id,question_id,difficulty,status");
  const { data: bps } = await admin.from("assessment_blueprints").select("skill_id,proficiency_level,difficulty_distribution,objective_ids,mode").eq("is_active", true);
  const vById = new Map((versions ?? []).map((v) => [v.id, v]));
  const out: ObjectiveCoverage[] = [];
  for (const o of objs ?? []) {
    const qs = (bank ?? []).filter((b) => b.objective_id === o.id);
    const approved = [0, 0, 0, 0, 0];
    let pending = 0;
    for (const b of qs) {
      const cur = b.current_version_id ? vById.get(b.current_version_id) : null;
      if (cur && cur.status === "approved" && !b.is_retired) approved[cur.difficulty - 1]++;
      pending += (versions ?? []).filter((v) => v.question_id === b.id && (v.status === "validated" || v.status === "needs_review")).length;
    }
    // Aggregate accuracy on first exposures only, shown only above the threshold.
    const { data: agg } = await admin.from("question_responses").select("user_id,is_correct,skipped,exposure_number").eq("objective_id", o.id).eq("mode", "standardized").eq("exposure_number", 1).limit(20000);
    const answered = (agg ?? []).filter((r) => !r.skipped);
    const students = new Set(answered.map((r) => r.user_id)).size;
    const accuracy = students >= minStudents && answered.length ? answered.filter((r) => r.is_correct).length / answered.length : null;
    const notes: string[] = [];
    const total = approved.reduce((s, x) => s + x, 0);
    if (!total) notes.push("ยังไม่มีข้อสอบที่ใช้งานได้ (ยังไม่ถูกวัด)");
    const inBlueprint = (bps ?? []).some((b) => b.skill_id === o.skill_id && b.proficiency_level === o.proficiency_level && (!(b.objective_ids as number[])?.length || (b.objective_ids as number[]).includes(o.id)));
    if (!inBlueprint) notes.push("ไม่อยู่ใน blueprint ใด");
    for (const b of (bps ?? []).filter((x) => x.skill_id === o.skill_id && x.proficiency_level === o.proficiency_level && x.mode === "standardized")) {
      const dist = b.difficulty_distribution as Record<string, number>;
      for (let d = 1; d <= 5; d++) if ((dist[String(d)] ?? 0) > 0 && approved[d - 1] === 0) { notes.push(`ไม่มีข้อ D${d} ที่ blueprint ต้องใช้`); }
    }
    if (accuracy != null && accuracy < 0.5) notes.push(`นักเรียนตอบถูกเฉลี่ย ${Math.round(accuracy * 100)}%: อาจเป็นจุดที่นักเรียนส่วนใหญ่ยังอ่อน หรือข้อสอบกลุ่มนี้มีปัญหา`);
    if (accuracy != null && accuracy > 0.9) notes.push(`ตอบถูกเฉลี่ย ${Math.round(accuracy * 100)}%: ข้อสอบกลุ่มนี้อาจง่ายเกินไปสำหรับระดับนี้`);
    out.push({ objectiveId: o.id, code: o.code, subskill: o.subskill_name_th, skillId: o.skill_id, level: o.proficiency_level, approvedByDifficulty: approved, pending, uniqueStudents: students, accuracy, notes });
  }
  return out;
}
