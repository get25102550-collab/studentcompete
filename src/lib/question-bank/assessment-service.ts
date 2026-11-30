import "server-only";
import type { Database } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { approvedPool, bankReady, blueprintObjectives, toBlueprint, type Admin } from "./db";
import { pickPracticeQuestion, selectStandardized, nextAdaptiveState, START_STATE, type AdaptiveState, type Candidate } from "./selection";
import { decideStandardized, scoreBank } from "./scoring";
import type { Blueprint, Choice } from "./types";

/** QuestionSelectionService + AssessmentScoringService for bank-based assessments. */

const ABANDON_AFTER_MS = 24 * 3600_000;

async function currentLevel(admin: Admin, userId: string, skillId: number) {
  const { data } = await admin.from("latest_skill_results").select("level,status").eq("user_id", userId).eq("skill_id", skillId).maybeSingle();
  return data?.status === "assessed" && data.level ? data.level : null;
}

async function recentQuestionIds(admin: Admin, userId: string, days: number) {
  if (days <= 0) return new Set<string>();
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const { data } = await admin.from("question_responses").select("question_id").eq("user_id", userId).gte("created_at", since).limit(5000);
  return new Set((data ?? []).map((r) => r.question_id));
}

async function recordShortfalls(admin: Admin, bp: Blueprint, shortfalls: { difficulty: number; objectiveId: number | null; needed: number }[]) {
  for (const s of shortfalls) {
    const { error } = await admin.from("question_generation_requests").insert({
      skill_id: bp.skill_id, proficiency_level: bp.proficiency_level, objective_id: s.objectiveId, difficulty: s.difficulty,
      needed: Math.min(50, s.needed), reason: `${bp.mode === "standardized" ? "แบบประเมินมาตรฐาน" : "โหมดฝึก"} "${bp.title}" มีข้อสอบ D${s.difficulty} ไม่พอ`,
    });
    if (error && error.code !== "23505") console.error("[bank] shortfall", error.message);
  }
}

export type StartResult = { ok: true; attemptId: string } | { ok: false; error: string };

export async function startBankAttempt(admin: Admin, userId: string, blueprintId: number): Promise<StartResult> {
  const { data: row } = await admin.from("assessment_blueprints").select("*").eq("id", blueprintId).eq("is_active", true).maybeSingle();
  if (!row) return { ok: false, error: "ไม่พบแบบประเมินนี้" };
  const bp = toBlueprint(row);

  // Resume an unfinished attempt instead of creating a new one.
  const { data: open } = await admin.from("bank_attempts").select("id,started_at").eq("user_id", userId).eq("blueprint_id", bp.id).eq("status", "in_progress").order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (open && Date.now() - new Date(open.started_at).getTime() < ABANDON_AFTER_MS) return { ok: true, attemptId: open.id };
  if (open) await admin.from("bank_attempts").update({ status: "abandoned" }).eq("id", open.id).eq("status", "in_progress");

  const objectives = await blueprintObjectives(admin, bp);
  if (!objectives.length) return { ok: false, error: "แบบประเมินนี้ยังไม่มีจุดประสงค์การเรียนรู้" };
  const pool = (await approvedPool(admin, bp.skill_id, bp.proficiency_level)).filter((c) => objectives.some((o) => o.id === c.objectiveId));
  const recent = await recentQuestionIds(admin, userId, bp.repeat_window_days);
  const { count: prior } = await admin.from("bank_attempts").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("skill_id", bp.skill_id).eq("proficiency_level", bp.proficiency_level).eq("mode", bp.mode);
  const level = await currentLevel(admin, userId, bp.skill_id);

  const id = crypto.randomUUID();
  let picks: Candidate[] = [];
  if (bp.mode === "standardized") {
    const sel = selectStandardized({ blueprint: bp, objectiveIds: objectives.map((o) => o.id), pool, recent, seed: id });
    if (!sel.ok) {
      await recordShortfalls(admin, bp, sel.shortfalls);
      return { ok: false, error: "คลังข้อสอบของแบบประเมินนี้ยังมีไม่พอตามโครงสร้างที่กำหนด จึงยังเปิดให้ทำไม่ได้ ระบบแจ้งผู้ดูแลให้เพิ่มข้อสอบแล้ว" };
    }
    picks = sel.picks;
  } else {
    if (pool.length < Math.min(5, bp.total_questions)) {
      await recordShortfalls(admin, bp, [{ difficulty: 2, objectiveId: objectives[0].id, needed: 5 }]);
      return { ok: false, error: "คลังข้อสอบสำหรับฝึกยังมีไม่พอ ระบบแจ้งผู้ดูแลให้เพิ่มข้อสอบแล้ว" };
    }
  }

  const { error } = await admin.from("bank_attempts").insert({
    id, user_id: userId, skill_id: bp.skill_id, proficiency_level: bp.proficiency_level, blueprint_id: bp.id, mode: bp.mode,
    attempt_number: (prior ?? 0) + 1, student_level_at_start: level, total_count: bp.total_questions,
    adaptive_state: bp.mode === "practice" ? START_STATE : null,
  });
  if (error) return { ok: false, error: "เริ่มแบบประเมินไม่สำเร็จ" };
  if (picks.length) {
    const { error: e2 } = await admin.from("assessment_question_assignments").insert(picks.map((p, i) => ({
      attempt_id: id, position: i + 1, question_version_id: p.versionId, objective_id: p.objectiveId, difficulty: p.difficulty,
    })));
    if (e2) { await admin.from("bank_attempts").delete().eq("id", id); return { ok: false, error: "เริ่มแบบประเมินไม่สำเร็จ" }; }
  } else {
    const first = await nextPractice(admin, userId, id, bp, START_STATE, new Set());
    if (!first) { await admin.from("bank_attempts").delete().eq("id", id); return { ok: false, error: "เริ่มแบบประเมินไม่สำเร็จ" }; }
  }
  return { ok: true, attemptId: id };
}

/** Choose and assign the next adaptive practice question. */
async function nextPractice(admin: Admin, userId: string, attemptId: string, bp: Blueprint, state: AdaptiveState, used: Set<string>) {
  const objectives = await blueprintObjectives(admin, bp);
  const pool = (await approvedPool(admin, bp.skill_id, bp.proficiency_level)).filter((c) => objectives.some((o) => o.id === c.objectiveId));
  const recent = await recentQuestionIds(admin, userId, 30);
  // Weak subskills from the student's own history at this skill+level.
  const { data: hist } = await admin.from("question_responses").select("objective_id,is_correct").eq("user_id", userId).eq("skill_id", bp.skill_id).eq("proficiency_level", bp.proficiency_level).order("created_at", { ascending: false }).limit(300);
  const agg = new Map<number, { n: number; c: number }>();
  for (const r of hist ?? []) { const a = agg.get(r.objective_id) ?? { n: 0, c: 0 }; a.n++; if (r.is_correct) a.c++; agg.set(r.objective_id, a); }
  const accuracy = new Map([...agg].filter(([, a]) => a.n >= 2).map(([o, a]) => [o, a.c / a.n]));
  const position = used.size + 1;
  const pick = pickPracticeQuestion({ pool, state, used, recent, accuracy, seed: `${attemptId}:${position}` });
  if (!pick) return null;
  const { error } = await admin.from("assessment_question_assignments").insert({ attempt_id: attemptId, position, question_version_id: pick.versionId, objective_id: pick.objectiveId, difficulty: pick.difficulty });
  return error ? null : pick;
}

export type AttemptView = {
  attempt: { id: string; mode: "standardized" | "practice"; status: string; skill_id: number; proficiency_level: number; total: number; started_at: string; score_pct: number | null; passed: boolean | null; decision_note: string | null; correct_count: number | null; answered_count: number | null; result_id: string | null };
  blueprint: { title: string; pass_pct: number; time_limit_minutes: number | null };
  answeredCount: number;
  current: null | { position: number; prompt: string; code: string | null; choices: Choice[]; difficulty: number };
  feedback: null | { position: number; correct: boolean; skipped: boolean; selected: string | null; correctChoice: string; explanation: string };
  review: { position: number; prompt: string; code: string | null; choices: Choice[]; selected: string | null; correct: boolean; skipped: boolean; correctChoice: string; explanation: string; objective: string; difficulty: number }[];
  weak: { objective: string; accuracy: number; answered: number }[];
};

/** Everything the take page needs. Never returns the answer key for an unanswered question. */
export async function getAttemptView(admin: Admin, userId: string, attemptId: string, feedbackPosition?: number): Promise<AttemptView | null> {
  const { data: a } = await admin.from("bank_attempts").select("*").eq("id", attemptId).maybeSingle();
  if (!a || a.user_id !== userId) return null;
  const { data: bp } = await admin.from("assessment_blueprints").select("title,pass_pct,time_limit_minutes").eq("id", a.blueprint_id).single();
  const { data: asg } = await admin.from("assessment_question_assignments").select("*").eq("attempt_id", attemptId).order("position");
  const assignments = asg ?? [];
  const { data: resp } = await admin.from("question_responses").select("position,selected_choice,is_correct,skipped").eq("attempt_id", attemptId);
  const responses = new Map((resp ?? []).map((r) => [r.position, r]));
  const next = a.status === "in_progress" ? assignments.find((x) => !responses.has(x.position)) : undefined;

  const versionIds = assignments.map((x) => x.question_version_id);
  const { data: versions } = versionIds.length ? await admin.from("question_versions").select("id,prompt,code,choices,correct_choice,explanation").in("id", versionIds) : { data: [] };
  const vById = new Map((versions ?? []).map((v) => [v.id, v]));

  let current: AttemptView["current"] = null;
  if (next) {
    const v = vById.get(next.question_version_id)!;
    // Server-side timing: the clock for this question starts when it is first shown.
    if (!next.shown_at) await admin.from("assessment_question_assignments").update({ shown_at: new Date().toISOString() }).eq("attempt_id", attemptId).eq("position", next.position).is("shown_at", null);
    current = { position: next.position, prompt: v.prompt, code: v.code, choices: v.choices as Choice[], difficulty: next.difficulty };
  }

  let feedback: AttemptView["feedback"] = null;
  if (a.mode === "practice" && feedbackPosition) {
    const r = responses.get(feedbackPosition);
    const x = assignments.find((y) => y.position === feedbackPosition);
    const v = x && vById.get(x.question_version_id);
    if (r && v) feedback = { position: feedbackPosition, correct: r.is_correct, skipped: r.skipped, selected: r.selected_choice, correctChoice: v.correct_choice, explanation: v.explanation };
  }

  let review: AttemptView["review"] = [];
  let weak: AttemptView["weak"] = [];
  if (a.status === "completed") {
    const objIds = [...new Set(assignments.map((x) => x.objective_id))];
    const { data: objs } = await admin.from("learning_objectives").select("id,subskill_name_th,code").in("id", objIds);
    const oById = new Map((objs ?? []).map((o) => [o.id, o]));
    review = assignments.map((x) => {
      const v = vById.get(x.question_version_id)!;
      const r = responses.get(x.position);
      return { position: x.position, prompt: v.prompt, code: v.code, choices: v.choices as Choice[], selected: r?.selected_choice ?? null, correct: !!r?.is_correct, skipped: r?.skipped ?? true, correctChoice: v.correct_choice, explanation: v.explanation, objective: oById.get(x.objective_id)?.subskill_name_th ?? "", difficulty: x.difficulty };
    });
    const agg = new Map<string, { n: number; c: number }>();
    for (const r of review) { const k = r.objective; const g = agg.get(k) ?? { n: 0, c: 0 }; g.n++; if (r.correct) g.c++; agg.set(k, g); }
    weak = [...agg].filter(([, g]) => g.n >= 2 && g.c / g.n < 0.6).map(([objective, g]) => ({ objective, accuracy: g.c / g.n, answered: g.n }));
  }

  return {
    attempt: { id: a.id, mode: a.mode as "standardized" | "practice", status: a.status, skill_id: a.skill_id, proficiency_level: a.proficiency_level, total: a.total_count ?? assignments.length, started_at: a.started_at, score_pct: a.score_pct, passed: a.passed, decision_note: a.decision_note, correct_count: a.correct_count, answered_count: a.answered_count, result_id: a.result_id },
    blueprint: { title: bp?.title ?? "แบบประเมิน", pass_pct: bp?.pass_pct ?? 70, time_limit_minutes: bp?.time_limit_minutes ?? null },
    answeredCount: responses.size,
    current,
    feedback,
    review,
    weak,
  };
}

export type AnswerResult = { ok: true; finished: boolean; position: number } | { ok: false; error: string };

/** Record one answer (or skip). Scoring is deterministic and happens on the server. */
export async function answerQuestion(admin: Admin, userId: string, attemptId: string, position: number, choice: string | null): Promise<AnswerResult> {
  const { data: a } = await admin.from("bank_attempts").select("*").eq("id", attemptId).maybeSingle();
  if (!a || a.user_id !== userId) return { ok: false, error: "ไม่พบแบบประเมินนี้" };
  if (a.status !== "in_progress") return { ok: false, error: "แบบประเมินนี้จบแล้ว" };
  const { data: x } = await admin.from("assessment_question_assignments").select("*").eq("attempt_id", attemptId).eq("position", position).maybeSingle();
  if (!x) return { ok: false, error: "ไม่พบคำถามข้อนี้" };
  const { data: v } = await admin.from("question_versions").select("id,question_id,choices,correct_choice").eq("id", x.question_version_id).single();
  if (!v) return { ok: false, error: "ไม่พบคำถามข้อนี้" };
  const skipped = choice == null;
  if (!skipped && !(v.choices as Choice[]).some((c) => c.id === choice)) return { ok: false, error: "ตัวเลือกไม่ถูกต้อง" };
  const now = Date.now();
  const responseMs = x.shown_at ? Math.max(0, now - new Date(x.shown_at).getTime()) : null;
  const { count: seen } = await admin.from("question_responses").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("question_id", v.question_id);
  const correct = !skipped && choice === v.correct_choice;

  const { error } = await admin.from("question_responses").insert({
    attempt_id: attemptId, position, question_version_id: v.id, question_id: v.question_id, user_id: userId,
    skill_id: a.skill_id, proficiency_level: a.proficiency_level, objective_id: x.objective_id, difficulty: x.difficulty, mode: a.mode,
    selected_choice: skipped ? null : choice, is_correct: correct, skipped, response_ms: responseMs, exposure_number: (seen ?? 0) + 1, attempt_number: a.attempt_number,
  });
  if (error) {
    if (error.code === "23505") return { ok: true, finished: false, position }; // double submit: already recorded
    console.error("[bank] answer", error.message);
    return { ok: false, error: "บันทึกคำตอบไม่สำเร็จ" };
  }
  await admin.from("assessment_question_assignments").update({ answered_at: new Date(now).toISOString() }).eq("attempt_id", attemptId).eq("position", position);

  if (a.mode === "practice") {
    const state = nextAdaptiveState((a.adaptive_state as AdaptiveState | null) ?? START_STATE, correct);
    await admin.from("bank_attempts").update({ adaptive_state: state }).eq("id", attemptId);
    if (position >= (a.total_count ?? 10)) { await finishAttempt(admin, userId, attemptId); return { ok: true, finished: true, position }; }
    const { data: bpRow } = await admin.from("assessment_blueprints").select("*").eq("id", a.blueprint_id).single();
    const { data: used } = await admin.from("assessment_question_assignments").select("question_version_id").eq("attempt_id", attemptId);
    const { data: usedQ } = await admin.from("question_versions").select("question_id").in("id", (used ?? []).map((u) => u.question_version_id));
    const next = await nextPractice(admin, userId, attemptId, toBlueprint(bpRow!), state, new Set((usedQ ?? []).map((u) => u.question_id)));
    if (!next) { await finishAttempt(admin, userId, attemptId); return { ok: true, finished: true, position }; }
    return { ok: true, finished: false, position };
  }
  const { count: remaining } = await admin.from("assessment_question_assignments").select("position", { count: "exact", head: true }).eq("attempt_id", attemptId).is("answered_at", null);
  if (!remaining) { await finishAttempt(admin, userId, attemptId); return { ok: true, finished: true, position }; }
  return { ok: true, finished: false, position };
}

/** Score a finished attempt. Standardized results may write a skill level; practice never does. */
export async function finishAttempt(admin: Admin, userId: string, attemptId: string) {
  const { data: a } = await admin.from("bank_attempts").select("*").eq("id", attemptId).maybeSingle();
  if (!a || a.user_id !== userId || a.status !== "in_progress") return;
  const { data: resp } = await admin.from("question_responses").select("objective_id,is_correct,skipped").eq("attempt_id", attemptId);
  const rows = (resp ?? []).map((r) => ({ correct: r.is_correct, skipped: r.skipped }));
  const total = a.mode === "practice" ? rows.length : (a.total_count ?? rows.length);
  const score = scoreBank(rows, total);
  const update: Database["public"]["Tables"]["bank_attempts"]["Update"] = { status: "completed", completed_at: new Date().toISOString(), correct_count: score.correct, answered_count: score.answered, total_count: total, score_pct: score.pct };

  if (a.mode === "standardized") {
    const { data: bp } = await admin.from("assessment_blueprints").select("pass_pct").eq("id", a.blueprint_id).single();
    const objectives = new Set((resp ?? []).map((r) => r.objective_id));
    const covered = new Set((resp ?? []).filter((r) => r.is_correct).map((r) => r.objective_id));
    const level = await currentLevel(admin, userId, a.skill_id);
    const decision = decideStandardized({ score, passPct: bp?.pass_pct ?? 70, level: a.proficiency_level, currentLevel: level, objectivesCovered: covered.size, objectivesTotal: objectives.size });
    update.passed = decision.passed;
    if (decision.recordLevel) {
      const { data: rubric } = await admin.from("rubric_versions").select("id").eq("skill_id", a.skill_id).eq("is_current", true).single();
      if (rubric) {
        const { data: result } = await admin.from("assessment_results").insert({
          user_id: userId, skill_id: a.skill_id, rubric_version_id: rubric.id, method: "test", status: "assessed", level: decision.recordLevel,
          knowledge_pct: score.pct, application_pct: null,
          rationale: `แบบประเมินมาตรฐานจากคลังข้อสอบ: ${decision.rationale} ระดับ 4 (ขั้นสูง) ต้องมีงานปฏิบัติที่ผ่านการตรวจตามเกณฑ์`,
        }).select("id").single();
        if (result) update.result_id = result.id;
      }
    }
    update.decision_note = decision.rationale;
  }
  await admin.from("bank_attempts").update(update).eq("id", attemptId).eq("status", "in_progress");
}

/** Blueprints a student can take, with whether the bank can currently fill them. */
/** Can a student start this blueprint now? (enough approved questions at every difficulty) */
export async function blueprintReady(admin: Admin, b: { skill_id: number; proficiency_level: number; mode: string; total_questions: number; difficulty_distribution?: unknown }) {
  const pool = await approvedPool(admin, b.skill_id, b.proficiency_level);
  if (b.mode === "practice") return pool.length >= Math.min(5, b.total_questions);
  const dist = (b.difficulty_distribution ?? {}) as Record<string, number>;
  return Object.entries(dist).every(([d, n]) => pool.filter((q) => q.difficulty === Number(d)).length >= Number(n));
}

/** Does this skill have a level test from the question bank that students can take now? */
export async function hasLevelTest(skillId: number) {
  if (!(await bankReady())) return false;
  const admin = createAdminClient();
  const { data } = await admin.from("assessment_blueprints").select("skill_id,proficiency_level,mode,total_questions,difficulty_distribution").eq("skill_id", skillId).eq("mode", "standardized").eq("is_active", true);
  for (const b of data ?? []) if (await blueprintReady(admin, b)) return true;
  return false;
}

export async function availableBlueprints(admin: Admin) {
  const { data } = await admin.from("assessment_blueprints").select("id,skill_id,proficiency_level,mode,title,total_questions,time_limit_minutes,pass_pct,difficulty_distribution").eq("is_active", true).order("skill_id").order("proficiency_level");
  return data ?? [];
}
