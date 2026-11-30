"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOnboardedUser } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, type ActionState } from "@/lib/action";
import { answersSchema, practicalSchema, str } from "@/lib/validation";
import { decideLevelFromTest, scoreAnswers, DEFAULT_SCORING, type Scoring } from "@/lib/domain/scoring";
import { validateUpload } from "@/lib/uploads";

/** Start a test attempt. Written with the service role so students can't forge attempts. */
export async function startAttempt(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const assessmentId = Number(str(fd, "assessment_id"));
  if (!Number.isInteger(assessmentId)) redirect("/assessments");
  const supabase = await createClient();
  const { data: a } = await supabase.from("assessments").select("id,skill_id,kind,is_published").eq("id", assessmentId).maybeSingle();
  if (!a || !a.is_published || a.kind === "practical") redirect("/assessments");
  const { data: rubric } = await supabase.from("rubric_versions").select("id").eq("skill_id", a.skill_id).eq("is_current", true).single();
  if (!rubric) redirect("/assessments");

  const admin = createAdminClient();
  // Reuse an unfinished attempt from the last 2 hours instead of piling up new ones.
  const { data: open } = await admin.from("assessment_attempts").select("id").eq("user_id", user.id).eq("assessment_id", a.id)
    .is("submitted_at", null).gte("started_at", new Date(Date.now() - 2 * 3600_000).toISOString()).limit(1).maybeSingle();
  let attemptId = open?.id;
  if (!attemptId) {
    const { data, error } = await admin.from("assessment_attempts").insert({ user_id: user.id, assessment_id: a.id, rubric_version_id: rubric.id }).select("id").single();
    if (error || !data) throw new Error("Could not start the assessment");
    attemptId = data.id;
  }
  redirect(`/assessments/${a.id}/take/${attemptId}`);
}

export async function submitAttempt(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const attemptId = str(fd, "attempt_id");
  const answers: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (k.startsWith("q_")) answers[k.slice(2)] = String(v);
  const parsed = answersSchema.safeParse(answers);
  if (!parsed.success) return { error: "คำตอบไม่ถูกต้อง" };

  const admin = createAdminClient();
  const { data: attempt } = await admin.from("assessment_attempts").select("id,user_id,assessment_id,rubric_version_id,submitted_at").eq("id", attemptId).maybeSingle();
  // Ownership is checked against the verified session, never a client value.
  if (!attempt || attempt.user_id !== user.id) return { error: "ไม่พบการทำแบบประเมินนี้" };
  if (attempt.submitted_at) return { error: "ส่งคำตอบชุดนี้ไปแล้ว" };

  const { data: questions } = await admin.from("assessment_questions").select("id,kind,correct_option").eq("assessment_id", attempt.assessment_id);
  if (!questions?.length) return { error: "แบบประเมินนี้ยังไม่มีคำถาม" };
  const unanswered = questions.filter((q) => !parsed.data[String(q.id)]);
  if (unanswered.length) return { error: `ยังไม่ได้ตอบ ${unanswered.length} ข้อ`, fieldErrors: Object.fromEntries(unanswered.map((q) => [`q_${q.id}`, "เลือกคำตอบ"])) };

  const { data: rubric } = await admin.from("rubric_versions").select("id,skill_id,scoring").eq("id", attempt.rubric_version_id).single();
  const { data: assessment } = await admin.from("assessments").select("skill_id").eq("id", attempt.assessment_id).single();
  if (!rubric || !assessment) return { error: "ไม่พบเกณฑ์การประเมิน" };

  const summary = scoreAnswers(questions as never, parsed.data);
  const decision = decideLevelFromTest(summary, { ...DEFAULT_SCORING, ...(rubric.scoring as Partial<Scoring>) });

  const { error: upErr } = await admin.from("assessment_attempts").update({
    submitted_at: new Date().toISOString(), answers: parsed.data,
    knowledge_correct: summary.knowledgeCorrect, knowledge_total: summary.knowledgeTotal,
    application_correct: summary.applicationCorrect, application_total: summary.applicationTotal,
  }).eq("id", attempt.id).is("submitted_at", null);
  if (upErr) return { error: friendlyDbError(upErr) };

  const { data: result, error } = await admin.from("assessment_results").insert({
    user_id: user.id, skill_id: assessment.skill_id, attempt_id: attempt.id, rubric_version_id: rubric.id, method: "test", status: "assessed",
    level: decision.level, knowledge_pct: summary.knowledgePct, application_pct: summary.applicationPct, rationale: `${decision.rationale} ${decision.ceilingNote}`,
  }).select("id").single();
  if (error || !result) return { error: friendlyDbError(error) };
  revalidatePath("/", "layout");
  redirect(`/skills/${assessment.skill_id}?result=${result.id}`);
}

export async function submitPractical(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = practicalSchema.safeParse({ assessment_id: str(fd, "assessment_id"), link_url: str(fd, "link_url"), reflection: str(fd, "reflection") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { data: a } = await supabase.from("assessments").select("id,skill_id,kind").eq("id", parsed.data.assessment_id).maybeSingle();
  if (!a || a.kind !== "practical") return { error: "ไม่พบงานปฏิบัตินี้" };
  const { data: rubric } = await supabase.from("rubric_versions").select("id").eq("skill_id", a.skill_id).eq("is_current", true).single();
  if (!rubric) return { error: "ไม่พบเกณฑ์การประเมิน" };

  const file = fd.get("file") as File | null;
  const v = await validateUpload(file, "portfolio", user.id);
  if (v && !v.ok) return { fieldErrors: { file: v.error } };
  if (!v && !parsed.data.link_url) return { fieldErrors: { link_url: "แนบลิงก์ผลงานหรืออัปโหลดไฟล์อย่างน้อย 1 อย่าง" } };
  let filePath: string | null = null;
  if (v?.ok) {
    const up = await supabase.storage.from("portfolio").upload(v.path, file!, { contentType: v.contentType, upsert: false });
    if (up.error) return { error: "อัปโหลดไฟล์ไม่สำเร็จ" };
    filePath = v.path;
  }
  const { error } = await supabase.from("practical_submissions").insert({
    user_id: user.id, assessment_id: a.id, rubric_version_id: rubric.id, link_url: parsed.data.link_url ?? null, file_path: filePath, reflection: parsed.data.reflection,
  });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/assessments/${a.id}`);
  return { ok: true, message: "ส่งงานแล้ว ผู้ตรวจจะประเมินตามเกณฑ์และแจ้งผลในการแจ้งเตือน" };
}

/** Stop developing a skill: the learning path is archived (kept in history), not deleted. */
export async function stopDeveloping(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  await supabase.from("learning_paths").update({ archived_at: new Date().toISOString() }).eq("id", str(fd, "path_id")).eq("user_id", user.id);
  revalidatePath("/assessments");
  revalidatePath("/learning-path");
}
