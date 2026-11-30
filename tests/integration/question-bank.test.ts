/**
 * Question bank end-to-end against a running local Supabase (`npx supabase start`).
 * Exercises the real services with the service-role client, and the access
 * rules with real student accounts through the public key. AI is not configured
 * in this test, so the AI review step is skipped (questions go to human review).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import type { Database } from "@/lib/database.types";
import { approveVersion, createEditedVersion, storeVersion } from "@/lib/question-bank/generation-service";
import { answerQuestion, getAttemptView, startBankAttempt } from "@/lib/question-bank/assessment-service";
import { decideRecommendation, runCalibration } from "@/lib/question-bank/calibration-service";
import type { DraftQuestion, Objective } from "@/lib/question-bank/types";

function env() {
  const out: Record<string, string> = { ...process.env } as Record<string, string>;
  try {
    for (const line of readFileSync(".env.local", "utf8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !out[m[1]]) out[m[1]] = m[2];
    }
  } catch { /* process env only */ }
  return out;
}
const E = env();
const URL = E.NEXT_PUBLIC_SUPABASE_URL, ANON = E.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SECRET = E.SUPABASE_SECRET_KEY;
const run = !!(URL && ANON && SECRET);
delete process.env.GEMINI_API_KEY;
type DB = SupabaseClient<Database>;
const admin = run ? createClient<Database>(URL, SECRET, { auth: { persistSession: false } }) : (null as unknown as DB);
const stamp = Date.now();
const SKILL = 30000 + (stamp % 2000);
const users: string[] = [];
let adminId = "", student: DB, studentId = "", objectives: Objective[] = [], bpStd = 0, bpPractice = 0, bpEmpty = 0;
let badVersion = "";

async function makeUser(tag: string, signIn = false) {
  const email = `qb-${tag}-${stamp}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: "Test-pass-1234", email_confirm: true, user_metadata: { full_name: `QB ${tag} ${stamp}` } });
  if (error) throw error;
  users.push(data.user.id);
  await admin.from("profiles").update({ education_level: "university", academic_year: 2, onboarding_completed_at: new Date().toISOString(), onboarding_step: 3 }).eq("id", data.user.id);
  if (!signIn) return { id: data.user.id, client: null as unknown as DB };
  const c = createClient<Database>(URL, ANON, { auth: { persistSession: false } });
  const s = await c.auth.signInWithPassword({ email, password: "Test-pass-1234" });
  if (s.error) throw s.error;
  return { id: data.user.id, client: c };
}

const DIST = { "1": 4, "2": 5, "3": 5, "4": 4, "5": 2 };

/** Make a student answer every question of a fresh standardized attempt. */
async function takeStandardized(userId: string, ability: number) {
  const start = await startBankAttempt(admin, userId, bpStd);
  if (!start.ok) throw new Error(start.error);
  const { data: asg } = await admin.from("assessment_question_assignments").select("position,question_version_id,difficulty").eq("attempt_id", start.attemptId).order("position");
  for (const x of asg ?? []) {
    // Simulate the page having shown the question 20 seconds ago (server-side timing).
    await admin.from("assessment_question_assignments").update({ shown_at: new Date(Date.now() - 20_000).toISOString() }).eq("attempt_id", start.attemptId).eq("position", x.position);
    const { data: v } = await admin.from("question_versions").select("correct_choice").eq("id", x.question_version_id).single();
    let choice: string;
    if (x.question_version_id === badVersion) choice = ability > 0.5 ? "a" : v!.correct_choice; // strong students pick "a"
    else choice = ability * 6 >= x.difficulty ? v!.correct_choice : (v!.correct_choice === "a" ? "b" : "a");
    const r = await answerQuestion(admin, userId, start.attemptId, x.position, choice);
    if (!r.ok) throw new Error(r.error);
  }
  return start.attemptId;
}

describe.skipIf(!run)("question bank", () => {
  beforeAll(async () => {
    const a = await makeUser("admin");
    adminId = a.id;
    await admin.from("app_admins").insert({ user_id: adminId });
    const s = await makeUser("student", true);
    student = s.client; studentId = s.id;

    await admin.from("skills").insert({ id: SKILL, domain_id: 1, code: `qbtest_${stamp}`, name_th: `ทดสอบ ${stamp}`, name_en: `Test ${stamp}` });
    await admin.from("rubric_versions").insert({ skill_id: SKILL, version: "1.0", descriptors: { "1": { can_do: "พื้นฐาน" }, "2": { can_do: "-" }, "3": { can_do: "-" }, "4": { can_do: "-" } } });
    const { data: objs } = await admin.from("learning_objectives").insert(["A", "B", "C", "D"].map((k) => ({
      skill_id: SKILL, subskill_code: `sub_${k.toLowerCase()}`, subskill_name_th: `ทักษะย่อย ${k}`, code: `T.${k}`, proficiency_level: 1,
      description_th: `จุดประสงค์ ${k}`, allowed_topics: ["ตัวแปร"], forbidden_terms: ["class "],
    }))).select("*");
    objectives = objs as Objective[];
    await admin.from("learning_objectives").insert({ skill_id: SKILL, subskill_code: "sub_e", subskill_name_th: "ระดับสอง", code: "T.E", proficiency_level: 2, description_th: "จุดประสงค์ระดับสอง", allowed_topics: ["ตัวแปร"] });
    const { data: bps } = await admin.from("assessment_blueprints").insert([
      { skill_id: SKILL, proficiency_level: 1, mode: "standardized", title: "ทดสอบมาตรฐาน", total_questions: 20, difficulty_distribution: DIST, pass_pct: 60 },
      { skill_id: SKILL, proficiency_level: 1, mode: "practice", title: "ทดสอบฝึก", total_questions: 6, difficulty_distribution: { "1": 2, "2": 1, "3": 1, "4": 1, "5": 1 }, pass_pct: 70 },
      { skill_id: SKILL, proficiency_level: 2, mode: "standardized", title: "ระดับ 2 ไม่มีข้อสอบ", total_questions: 5, difficulty_distribution: { "3": 5 }, pass_pct: 70 },
    ]).select("id,mode,proficiency_level");
    bpStd = bps!.find((b) => b.mode === "standardized" && b.proficiency_level === 1)!.id;
    bpPractice = bps!.find((b) => b.mode === "practice")!.id;
    bpEmpty = bps!.find((b) => b.proficiency_level === 2)!.id;

    // Exactly the 20 questions the blueprint needs, so every attempt gets all of them.
    let n = 0;
    for (const [d, count] of Object.entries(DIST)) {
      for (let i = 0; i < count; i++) {
        const o = objectives[n % 4];
        const draft: DraftQuestion = { prompt: `คำถามทดสอบหมายเลข ${n} ระดับ D${d} รหัส ${stamp}-${n * 7919}`, code: null, choices: [{ id: "a", text: `ก${n}` }, { id: "b", text: `ข${n}` }, { id: "c", text: `ค${n}` }, { id: "d", text: `ง${n}` }], correct_choice: "c", explanation: "คำอธิบายเฉลยที่ยาวพอสำหรับการตรวจสอบ", difficulty: Number(d), objective_code: o.code, topics_used: [] };
        await storeVersion(admin, adminId, { objective: o, draft, stages: [], status: "validated", model: "test", reviewModel: null, embedding: null });
        n++;
      }
    }
    const { data: qb } = await admin.from("question_bank").select("id").eq("skill_id", SKILL);
    const { data: vs } = await admin.from("question_versions").select("id,difficulty").in("question_id", qb!.map((q) => q.id));
    for (const v of vs ?? []) expect(await approveVersion(admin, adminId, v.id)).toBeNull();
    badVersion = vs!.find((v) => v.difficulty === 3)!.id;
  }, 120_000);

  afterAll(async () => {
    for (const id of users) await admin.auth.admin.deleteUser(id);
  });

  it("students cannot read the bank, answer keys, responses or attempts directly", async () => {
    for (const t of ["question_versions", "question_bank", "learning_objectives", "question_responses", "bank_attempts", "calibration_recommendations"] as const) {
      const { data } = await student.from(t).select("*").limit(5);
      expect(data ?? []).toEqual([]);
    }
  });

  it("published question versions are immutable and cannot be deleted", async () => {
    const { error } = await admin.from("question_versions").update({ prompt: "changed prompt text" }).eq("id", badVersion);
    expect(error?.message).toMatch(/immutable/);
    const { error: del } = await admin.from("question_versions").delete().eq("id", badVersion);
    expect(del?.message).toMatch(/append-only/);
  });

  it("a standardized attempt follows the blueprint and hides the answer key", async () => {
    const start = await startBankAttempt(admin, studentId, bpStd);
    expect(start.ok).toBe(true);
    if (!start.ok) return;
    const { data: asg } = await admin.from("assessment_question_assignments").select("difficulty,objective_id").eq("attempt_id", start.attemptId);
    expect([1, 2, 3, 4, 5].map((d) => asg!.filter((x) => x.difficulty === d).length)).toEqual([4, 5, 5, 4, 2]);
    expect(new Set(asg!.map((x) => x.objective_id)).size).toBe(4);
    const view = await getAttemptView(admin, studentId, start.attemptId);
    expect(view?.current).toBeTruthy();
    expect(JSON.stringify(view?.current)).not.toMatch(/correct/);
    // Another user cannot open it.
    expect(await getAttemptView(admin, adminId, start.attemptId)).toBeNull();
    // Starting again resumes the same attempt.
    const again = await startBankAttempt(admin, studentId, bpStd);
    expect(again.ok && again.attemptId).toBe(start.attemptId);
    await admin.from("bank_attempts").update({ status: "abandoned" }).eq("id", start.attemptId);
  });

  it("scores deterministically and records a level only when passed", async () => {
    const attemptId = await takeStandardized(studentId, 1);
    const { data: a } = await admin.from("bank_attempts").select("*").eq("id", attemptId).single();
    expect(a!.status).toBe("completed");
    expect(a!.score_pct).toBe(95); // all correct except the "bad" question, which strong students miss
    expect(a!.passed).toBe(true);
    const { data: r } = await admin.from("assessment_results").select("level,method").eq("id", a!.result_id!).single();
    expect(r).toEqual({ level: 1, method: "test" });
    const { data: resp } = await admin.from("question_responses").select("response_ms,exposure_number").eq("attempt_id", attemptId);
    expect(resp!.length).toBe(20);
    expect(resp!.every((x) => x.response_ms! >= 19_000 && x.exposure_number === 1)).toBe(true);
    // A second attempt by the same student is marked as a repeat exposure.
    const second = await takeStandardized(studentId, 1);
    const { data: resp2 } = await admin.from("question_responses").select("exposure_number").eq("attempt_id", second);
    expect(resp2!.every((x) => x.exposure_number === 2)).toBe(true);
  }, 60_000);

  it("refuses an incomplete standardized test and records the shortfall", async () => {
    const r = await startBankAttempt(admin, studentId, bpEmpty);
    expect(r.ok).toBe(false);
    const { data } = await admin.from("question_generation_requests").select("difficulty,needed").eq("skill_id", SKILL).eq("status", "open");
    expect(data?.some((x) => x.difficulty === 3)).toBe(true);
  });

  it("practice adapts, gives no skill level, and is marked as practice", async () => {
    const { count: before } = await admin.from("assessment_results").select("id", { count: "exact", head: true }).eq("user_id", studentId);
    const start = await startBankAttempt(admin, studentId, bpPractice);
    if (!start.ok) throw new Error(start.error);
    for (let pos = 1; pos <= 6; pos++) {
      const { data: x } = await admin.from("assessment_question_assignments").select("question_version_id,difficulty").eq("attempt_id", start.attemptId).eq("position", pos).single();
      const { data: v } = await admin.from("question_versions").select("correct_choice").eq("id", x!.question_version_id).single();
      const r = await answerQuestion(admin, studentId, start.attemptId, pos, v!.correct_choice);
      expect(r.ok).toBe(true);
    }
    const { data: asg } = await admin.from("assessment_question_assignments").select("difficulty").eq("attempt_id", start.attemptId).order("position");
    expect(asg!.map((x) => x.difficulty)).toEqual([2, 2, 3, 3, 4, 4]);
    const { data: a } = await admin.from("bank_attempts").select("status,mode,result_id").eq("id", start.attemptId).single();
    expect(a).toEqual({ status: "completed", mode: "practice", result_id: null });
    const { count: after } = await admin.from("assessment_results").select("id", { count: "exact", head: true }).eq("user_id", studentId);
    expect(after).toBe(before);
  }, 60_000);

  it("calibrates only with enough independent students, then versions the fix without touching history", async () => {
    // Below the threshold: no recommendation for this skill.
    await runCalibration(admin, "manual", adminId);
    const { data: none } = await admin.from("calibration_recommendations").select("id").eq("question_version_id", badVersion);
    expect(none).toEqual([]);

    // 54 more students (55 unique first exposures in total).
    for (let i = 0; i < 54; i++) {
      const u = await makeUser(`s${i}`);
      await takeStandardized(u.id, (i % 10) / 10 + 0.05);
    }
    await runCalibration(admin, "manual", adminId);
    const { data: stats } = await admin.from("question_performance_statistics").select("*").eq("question_version_id", badVersion).eq("mode", "standardized").order("computed_at", { ascending: false }).limit(1).single();
    expect(stats!.unique_students).toBe(55);
    expect(stats!.valid_responses).toBe(55); // the repeat attempt is not counted
    expect(stats!.total_responses).toBe(56);
    expect(stats!.sample_tier).toBe("candidate");
    expect(stats!.flags).toContain("negative_discrimination");
    expect(Number(stats!.point_biserial)).toBeLessThan(0);
    const { data: recs } = await admin.from("calibration_recommendations").select("*").eq("question_version_id", badVersion).eq("status", "open");
    expect(recs![0].action).toBe("fix_answer_key");

    // No proposed version yet: approving must not change anything.
    expect(await decideRecommendation(admin, adminId, recs![0].id, true)).toMatch(/ยังไม่มีฉบับปรับปรุง/);

    // A human fixes the key as a new version; it needs review (no AI here) and an approval.
    const { data: old } = await admin.from("question_versions").select("*").eq("id", badVersion).single();
    const made = await createEditedVersion(admin, adminId, badVersion, { prompt: old!.prompt, code: null, choices: old!.choices as never, correct_choice: "a", explanation: old!.explanation, difficulty: 3, objective_code: "", topics_used: [] });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.status).toBe("needs_review");
    const { data: resultsBefore } = await admin.from("assessment_results").select("id,level").eq("user_id", studentId);
    await admin.from("calibration_recommendations").update({ proposed_version_id: made.versionId }).eq("id", recs![0].id);
    expect(await decideRecommendation(admin, adminId, recs![0].id, true, "เฉลยเดิมผิด")).toBeNull();

    const { data: bank } = await admin.from("question_bank").select("current_version_id").eq("id", old!.question_id).single();
    expect(bank!.current_version_id).toBe(made.versionId);
    const { data: oldNow } = await admin.from("question_versions").select("status,correct_choice").eq("id", badVersion).single();
    expect(oldNow).toEqual({ status: "superseded", correct_choice: "c" });
    const { count: oldResponses } = await admin.from("question_responses").select("id", { count: "exact", head: true }).eq("question_version_id", badVersion).eq("mode", "standardized");
    expect(oldResponses).toBe(56);
    const { data: resultsAfter } = await admin.from("assessment_results").select("id,level").eq("user_id", studentId);
    expect(resultsAfter).toEqual(resultsBefore);
    const { data: approvals } = await admin.from("calibration_approvals").select("decision,published_version_id").eq("recommendation_id", recs![0].id);
    expect(approvals).toEqual([{ decision: "approved", published_version_id: made.versionId }]);
    const { error: tamper } = await admin.from("calibration_audit_logs").delete().gte("id", 0);
    expect(tamper?.message).toMatch(/append-only/);
  }, 600_000);
});
