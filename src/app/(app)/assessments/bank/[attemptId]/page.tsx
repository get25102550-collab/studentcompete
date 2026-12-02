import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOnboardedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady } from "@/lib/question-bank/db";
import { getAttemptView, type AttemptView } from "@/lib/question-bank/assessment-service";
import { getLocale } from "@/lib/i18n/server";
import { en, translateContent } from "@/lib/i18n/content";
import { getCatalog } from "@/lib/data/skills";
import { DIFFICULTY_LABELS } from "@/lib/question-bank/types";
import { Badge, Card, LinkButton } from "@/components/ui/core";
import { Alert, ProgressBar } from "@/components/ui/feedback";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { SkillLevelBadge } from "@/components/ui/skill";
import { answerBankAction } from "../../bank-actions";

export const metadata: Metadata = { title: "ทำแบบประเมิน" };
const UUID = /^[0-9a-f-]{36}$/i;

export default async function BankAttemptPage({ params, searchParams }: { params: Promise<{ attemptId: string }>; searchParams: Promise<{ fb?: string }> }) {
  const { attemptId } = await params;
  const sp = await searchParams;
  const { user } = await requireOnboardedUser();
  if (!UUID.test(attemptId) || !(await bankReady())) notFound();
  // Ownership is checked inside against the verified session user.
  const found = await getAttemptView(createAdminClient(), user.id, attemptId, sp.fb ? Number(sp.fb) : undefined);
  if (!found) notFound();
  const locale = await getLocale();
  const view = locale === "en" ? await inEnglish(found, user.id) : found;
  const { byId } = await getCatalog();
  const skill = byId.get(view.attempt.skill_id);
  const a = view.attempt;
  const practice = a.mode === "practice";
  const modeBadge = <span className="row" style={{ width: "fit-content" }}>{practice ? <Badge tone="info" size="sm">ฝึกทำ: ไม่นับเป็นระดับทักษะ</Badge> : <Badge tone="navy" size="sm">แบบประเมินมาตรฐาน</Badge>}</span>;

  if (a.status === "completed") {
    return (
      <Page narrow>
        <PageHeader eyebrow={skill?.name_th} title={view.blueprint.title} meta={modeBadge} />
        {practice ? (
          <Alert tone="info" title={`ฝึกเสร็จแล้ว ตอบถูก ${a.correct_count}/${a.total} ข้อ (${a.score_pct}%)`}>
            คะแนนฝึกใช้ดูจุดที่ควรฝึกเพิ่มเท่านั้น ไม่เปลี่ยนระดับทักษะของคุณ ถ้าต้องการยืนยันระดับ ให้ทำแบบประเมินมาตรฐาน
          </Alert>
        ) : (
          <Alert tone={a.passed ? "success" : "warning"} title={a.passed ? `ผ่าน ${a.score_pct}%` : `ยังไม่ผ่าน ${a.score_pct}%`}>
            {a.decision_note}
            {a.result_id && <div style={{ marginTop: 8 }}><SkillLevelBadge level={a.proficiency_level as 1} size="sm" /> <Link href={`/skills/${a.skill_id}?result=${a.result_id}`}>ดูรายงานทักษะ</Link></div>}
          </Alert>
        )}
        {!!view.weak.length && (
          <Card title="ทักษะย่อยที่ควรฝึกเพิ่ม">
            <ul style={{ margin: 0, paddingLeft: 18 }}>{view.weak.map((w) => <li key={w.objective}>{w.objective}: ตอบถูก {Math.round(w.accuracy * 100)}% จาก {w.answered} ข้อ</li>)}</ul>
          </Card>
        )}
        <Card title="ทบทวนคำตอบ">
          <div className="stack">
            {view.review.map((r) => (
              <div key={r.position} className="stack-sm">
                <div className="row" style={{ gap: 8 }}><span className="sc-overline">ข้อ {r.position} · {r.objective} · {DIFFICULTY_LABELS[r.difficulty as 1].code}</span>{r.skipped ? <Badge size="sm">ข้าม</Badge> : r.correct ? <Badge size="sm" tone="success">ถูก</Badge> : <Badge size="sm" tone="error">ผิด</Badge>}</div>
                <p style={{ margin: 0, fontWeight: 600 }}>{r.prompt}</p>
                {r.code && <pre className="code-block">{r.code}</pre>}
                {r.choices.map((c) => (
                  <div key={c.id} className={c.id === r.correctChoice ? "qb-choice qb-choice--key" : c.id === r.selected ? "qb-choice qb-choice--wrong" : "qb-choice"}>
                    <strong>{c.id.toUpperCase()}.</strong><span>{c.text}</span>{c.id === r.selected && <span className="sc-body-sm" style={{ marginLeft: "auto" }}>คำตอบของคุณ</span>}
                  </div>
                ))}
                <p className="sc-body-sm" style={{ margin: 0 }}><strong>คำอธิบาย:</strong> {r.explanation}</p>
              </div>
            ))}
          </div>
        </Card>
        <div className="row"><LinkButton href="/assessments" variant="outline">กลับไปหน้าแบบประเมิน</LinkButton></div>
      </Page>
    );
  }

  const q = view.current;
  return (
    <Page narrow>
      <PageHeader eyebrow={skill?.name_th} title={view.blueprint.title} meta={modeBadge}
        description={practice ? "ข้อถัดไปจะง่ายขึ้นหรือยากขึ้นตามคำตอบของคุณ และเลือกทักษะย่อยที่คุณยังอ่อนมาให้ฝึกบ่อยขึ้น" : `ทุกคนที่ทำแบบประเมินนี้ได้จำนวนข้อแต่ละระดับความยากเท่ากัน ตอบได้ครั้งเดียวต่อข้อ ข้ามได้ (นับเป็นไม่ถูก)${view.blueprint.time_limit_minutes ? ` · เวลาแนะนำ ${view.blueprint.time_limit_minutes} นาที` : ""}`} />
      <Card padding="compact"><ProgressBar label={`ข้อ ${Math.min(view.answeredCount + 1, a.total)} จาก ${a.total}`} value={view.answeredCount} max={a.total} size="sm" /></Card>
      {view.feedback && (
        <Alert tone={view.feedback.correct ? "success" : "warning"} title={view.feedback.skipped ? `ข้อที่แล้ว: ข้าม (เฉลยคือ ${view.feedback.correctChoice.toUpperCase()})` : view.feedback.correct ? "ข้อที่แล้ว: ถูกต้อง" : `ข้อที่แล้ว: ยังไม่ถูก (เฉลยคือ ${view.feedback.correctChoice.toUpperCase()})`}>
          {view.feedback.explanation}
        </Alert>
      )}
      {q ? (
        <ActionForm action={answerBankAction} className="stack" refreshOnSuccess={false} key={q.position}>
          <input type="hidden" name="attempt_id" value={a.id} />
          <input type="hidden" name="position" value={q.position} />
          <fieldset className="sc-card" style={{ gap: 14 }}>
            <legend className="sc-sr-only">ข้อ {q.position}</legend>
            {practice && <span className="sc-overline">ระดับความยาก {DIFFICULTY_LABELS[q.difficulty as 1].th}</span>}
            <p style={{ margin: 0, fontWeight: 600, fontSize: 16, color: "var(--color-text-heading)" }}>{q.prompt}</p>
            {q.code && <pre className="code-block">{q.code}</pre>}
            <div className="stack-sm" role="radiogroup">
              {q.choices.map((o) => (
                <label key={o.id} className="option-row">
                  <input type="radio" name="choice" value={o.id} />
                  <span><strong style={{ marginRight: 8 }}>{o.id.toUpperCase()}.</strong>{o.text}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <FormMessage />
          <div className="row" style={{ justifyContent: "space-between" }}>
            <SubmitButton variant="ghost" name="intent" value="skip">ข้าม</SubmitButton>
            <SubmitButton name="intent" value="answer" pendingText="กำลังบันทึก">{view.answeredCount + 1 >= a.total ? "ส่งคำตอบและดูผล" : "ส่งคำตอบ"}</SubmitButton>
          </div>
        </ActionForm>
      ) : (
        <Alert tone="info" title="กำลังสรุปผล">รีเฟรชหน้านี้อีกครั้ง</Alert>
      )}
    </Page>
  );
}

/**
 * Questions live in the database in Thai, so the page translator can't switch them.
 * In English mode the question, choices, explanations, objective names and title are
 * swapped for English versions (saved after the first translation, shared by everyone).
 */
async function inEnglish(view: AttemptView, userId: string): Promise<AttemptView> {
  const texts = [
    view.blueprint.title,
    view.current?.prompt, ...(view.current?.choices ?? []).map((c) => c.text),
    view.feedback?.explanation,
    ...view.review.flatMap((r) => [r.prompt, r.explanation, r.objective, ...r.choices.map((c) => c.text)]),
    ...view.weak.map((w) => w.objective),
  ];
  const m = await translateContent(texts, userId);
  if (!m.size) return view;
  const choices = (cs: { id: string; text: string }[]) => cs.map((c) => ({ ...c, text: en(m, c.text) }));
  return {
    ...view,
    blueprint: { ...view.blueprint, title: en(m, view.blueprint.title) },
    current: view.current && { ...view.current, prompt: en(m, view.current.prompt), choices: choices(view.current.choices) },
    feedback: view.feedback && { ...view.feedback, explanation: en(m, view.feedback.explanation) },
    review: view.review.map((r) => ({ ...r, prompt: en(m, r.prompt), explanation: en(m, r.explanation), objective: en(m, r.objective), choices: choices(r.choices) })),
    weak: view.weak.map((w) => ({ ...w, objective: en(m, w.objective) })),
  };
}
