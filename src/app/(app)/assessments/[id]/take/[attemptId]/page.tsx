import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Page, PageHeader } from "@/components/ui/page";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/forms";
import { QuestionList } from "@/components/assessment/question-list";
import { submitAttempt } from "../../../actions";

export const metadata: Metadata = { title: "ทำแบบประเมิน" };

export default async function TakePage({ params }: { params: Promise<{ id: string; attemptId: string }> }) {
  const { id, attemptId } = await params;
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  // RLS: only the owner's attempt is visible.
  const { data: attempt } = await supabase.from("assessment_attempts").select("id,assessment_id,submitted_at,started_at").eq("id", attemptId).maybeSingle();
  if (!attempt || attempt.assessment_id !== Number(id)) notFound();
  if (attempt.submitted_at) redirect(`/assessments/${id}`);
  const [{ data: a }, { data: qs }] = await Promise.all([
    supabase.from("assessments").select("title,time_limit_minutes").eq("id", Number(id)).single(),
    // correct answers are not selectable by students (column privileges)
    supabase.from("assessment_questions").select("id,kind,prompt,code,options,sort").eq("assessment_id", Number(id)).order("sort"),
  ]);
  void user;
  return (
    <Page narrow>
      <PageHeader title={a?.title ?? "แบบประเมิน"} description="เลือกคำตอบที่ดีที่สุดในแต่ละข้อ ตอบครบทุกข้อแล้วกดส่ง" />
      <ActionForm action={submitAttempt} className="stack" refreshOnSuccess={false}>
        <input type="hidden" name="attempt_id" value={attempt.id} />
        <QuestionList questions={(qs ?? []).map((q) => ({ ...q, options: q.options as { id: string; text: string }[] }))} startedAt={attempt.started_at} minutes={a?.time_limit_minutes ?? null} />
        <FormMessage />
        <div className="row" style={{ justifyContent: "flex-end" }}><SubmitButton size="lg" pendingText="กำลังให้คะแนน">ส่งคำตอบ</SubmitButton></div>
      </ActionForm>
    </Page>
  );
}
