import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady, requireReviewer } from "@/lib/question-bank/db";
import { STAGE_LABELS, type Choice, type StageResult } from "@/lib/question-bank/types";
import { thDateTime } from "@/lib/format";
import { Badge, Card } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { ActionForm, ConfirmSubmit, Field, FormMessage, Select, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { editVersionAction, retireQuestionAction, reviewVersionAction } from "../../actions";
import { DIFF_OPTIONS, NotReady, QbTabs, QuestionPreview, StatsTable, StatusPill } from "../../shared";

export const metadata: Metadata = { title: "ข้อสอบ" };
const UUID = /^[0-9a-f-]{36}$/i;

export default async function QuestionDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  await requireReviewer();
  const { id } = await params;
  const sp = await searchParams;
  if (!(await bankReady())) return <Page><NotReady /></Page>;
  if (!UUID.test(id)) notFound();
  const admin = createAdminClient();
  const { data: v } = await admin.from("question_versions").select("*").eq("id", id).maybeSingle();
  if (!v) notFound();
  const [{ data: bank }, { data: history }, { data: stats }] = await Promise.all([
    admin.from("question_bank").select("*").eq("id", v.question_id).single(),
    admin.from("question_versions").select("id,version,status,difficulty,source,created_at,reviewed_at,review_note,parent_version_id").eq("question_id", v.question_id).order("version"),
    admin.from("question_performance_statistics").select("*").eq("question_version_id", id).order("computed_at", { ascending: false }).limit(2),
  ]);
  const { data: obj } = await admin.from("learning_objectives").select("*").eq("id", bank!.objective_id).single();
  const { data: skill } = await admin.from("skills").select("name_th").eq("id", bank!.skill_id).single();
  const stages = ((v.validation as { stages?: StageResult[] })?.stages ?? []);
  const choices = v.choices as Choice[];
  const canReview = v.status === "validated" || v.status === "needs_review";
  const hasReject = stages.some((s) => s.severity === "reject");
  const parent = v.parent_version_id ? (await admin.from("question_versions").select("prompt,code,choices,correct_choice,explanation,difficulty,version").eq("id", v.parent_version_id).single()).data : null;

  return (
    <Page>
      <PageHeader eyebrow={`${skill?.name_th} · ระดับ ${bank!.proficiency_level} · ${obj?.code}`} title={`ข้อสอบ v${v.version}`} meta={<span className="row" style={{ width: "fit-content" }}><StatusPill status={v.status} /></span>} />
      <QbTabs active="bank" />
      {sp.created && <Alert tone="success" title="สร้างเวอร์ชันใหม่แล้ว">เวอร์ชันเดิมยังอยู่และยังใช้อยู่จนกว่าคุณจะอนุมัติเวอร์ชันนี้</Alert>}
      {bank!.is_retired && <Alert tone="info">ข้อนี้เลิกใช้แล้ว ไม่ถูกเลือกในแบบประเมินใหม่ ผลการประเมินเดิมยังอยู่ครบ</Alert>}
      <TwoCol side={380}>
        <div className="stack">
          {parent ? (
            <div className="qb-compare">
              <Card title={`เวอร์ชันเดิม v${parent.version}`}><QuestionPreview q={{ ...parent, choices: parent.choices as Choice[] }} /></Card>
              <Card title={`เวอร์ชันนี้ v${v.version}`}><QuestionPreview q={{ ...v, choices }} /></Card>
            </div>
          ) : <Card title="เนื้อหาข้อสอบ"><QuestionPreview q={{ ...v, choices }} /></Card>}
          {v.distractor_rationale && (
            <Card title="เหตุผลของตัวลวง">
              <ul style={{ margin: 0, paddingLeft: 18 }} className="sc-body-sm">{Object.entries(v.distractor_rationale as Record<string, string>).map(([k, t]) => <li key={k}><strong>{k.toUpperCase()}:</strong> {t}</li>)}</ul>
            </Card>
          )}
          <Card title="ผลการตรวจก่อนเผยแพร่" subtitle={`สร้างโดย ${v.generation_model ?? (v.source === "human" ? "ผู้ตรวจ" : "–")} · ตรวจความหมายโดย ${(v.validation as { review_model?: string })?.review_model ?? "ไม่ได้ตรวจด้วย AI"}`}>
            <div className="sc-table-wrap"><table className="sc-table"><tbody>
              {stages.map((s) => (
                <tr key={s.stage}><td style={{ whiteSpace: "nowrap" }}>{STAGE_LABELS[s.stage]}</td>
                  <td><Badge size="sm" tone={s.severity === "pass" ? "success" : s.severity === "review" ? "warning" : "error"}>{s.severity === "pass" ? "ผ่าน" : s.severity === "review" ? "ต้องให้คนตรวจ" : "ไม่ผ่าน"}</Badge></td>
                  <td className="sc-body-sm">{s.detail}</td></tr>
              ))}
            </tbody></table></div>
          </Card>
          {!!stats?.length && (
            <Card title="สถิติจากคำตอบจริง" subtitle={`คำนวณ ${thDateTime(stats[0].computed_at)} (${stats[0].mode === "standardized" ? "แบบมาตรฐาน" : "โหมดฝึก"})`}>
              <StatsTable s={stats[0]} choices={choices} correct={v.correct_choice} />
            </Card>
          )}
          <Card title="ขอบเขตที่อนุมัติ" subtitle={`${obj?.subskill_name_th} · ${obj?.description_th}`}>
            <p className="sc-body-sm" style={{ margin: 0 }}><strong>หัวข้อที่อนุญาต:</strong> {obj?.allowed_topics.join(", ")}</p>
            {!!obj?.excluded_topics.length && <p className="sc-body-sm" style={{ margin: 0 }}><strong>นอกขอบเขต:</strong> {obj.excluded_topics.join(", ")}</p>}
          </Card>
        </div>
        <div className="stack">
          {canReview && (
            <Card title="ตัดสิน">
              {hasReject && <Alert tone="error">ข้อนี้ไม่ผ่านขั้นที่ห้ามเผยแพร่ จึงอนุมัติไม่ได้ ให้แก้เป็นเวอร์ชันใหม่หรือปฏิเสธ</Alert>}
              <ActionForm action={reviewVersionAction} className="stack-sm">
                <input type="hidden" name="version_id" value={v.id} />
                <Field label="หมายเหตุ" htmlFor="note" name="note" optional><Textarea id="note" name="note" rows={2} maxLength={1000} /></Field>
                <FormMessage />
                <div className="inline-form">
                  {!hasReject && <SubmitButton name="decision" value="approve" size="sm">อนุมัติให้ใช้งาน</SubmitButton>}
                  <SubmitButton name="decision" value="reject" variant="outline" size="sm">ปฏิเสธ</SubmitButton>
                </div>
              </ActionForm>
            </Card>
          )}
          <Card title="แก้ไขเป็นเวอร์ชันใหม่" subtitle="ไม่เขียนทับของเดิม เวอร์ชันใหม่จะถูกตรวจทุกขั้นและรออนุมัติ">
            <ActionForm action={editVersionAction} className="stack-sm">
              <input type="hidden" name="version_id" value={v.id} />
              <Field label="โจทย์" htmlFor="prompt" name="prompt" required><Textarea id="prompt" name="prompt" rows={3} maxLength={1500} defaultValue={v.prompt} /></Field>
              <Field label="โค้ด" htmlFor="code" name="code" optional><Textarea id="code" name="code" rows={3} maxLength={2000} defaultValue={v.code ?? ""} /></Field>
              {(["a", "b", "c", "d"] as const).map((k) => (
                <Field key={k} label={`ตัวเลือก ${k.toUpperCase()}`} htmlFor={`c_${k}`} name={k} optional={k === "d"}><TextInput id={`c_${k}`} name={k} maxLength={400} defaultValue={choices.find((c) => c.id === k)?.text ?? ""} /></Field>
              ))}
              <Field label="เฉลย" htmlFor="correct_choice" name="correct_choice" required><Select id="correct_choice" name="correct_choice" defaultValue={v.correct_choice} options={["a", "b", "c", "d"].map((x) => ({ value: x, label: x.toUpperCase() }))} /></Field>
              <Field label="ความยาก" htmlFor="difficulty" name="difficulty" required><Select id="difficulty" name="difficulty" defaultValue={v.difficulty} options={DIFF_OPTIONS} /></Field>
              <Field label="คำอธิบายเฉลย" htmlFor="explanation" name="explanation" required><Textarea id="explanation" name="explanation" rows={3} maxLength={2000} defaultValue={v.explanation} /></Field>
              <FormMessage />
              <div><SubmitButton size="sm" variant="outline" pendingText="กำลังตรวจ">บันทึกเป็นเวอร์ชันใหม่</SubmitButton></div>
            </ActionForm>
          </Card>
          <Card title="ประวัติเวอร์ชัน">
            <div className="divided">
              {(history ?? []).map((h) => (
                <div key={h.id} style={{ padding: "8px 0" }} className="stack-sm">
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <Link href={`/admin/questions/q/${h.id}`}>{h.id === v.id ? <strong>v{h.version} (หน้านี้)</strong> : `v${h.version}`}</Link>
                    <StatusPill status={h.status} />
                  </div>
                  <span className="sc-body-sm sc-muted">D{h.difficulty} · {h.source === "ai" ? "AI" : h.source === "human" ? "คนแก้" : "ปรับเทียบ"} · {thDateTime(h.created_at)}{bank!.current_version_id === h.id ? " · ใช้งานอยู่" : ""}</span>
                  {h.review_note && <span className="sc-body-sm">“{h.review_note}”</span>}
                </div>
              ))}
            </div>
          </Card>
          {!bank!.is_retired && (
            <Card title="เลิกใช้ข้อนี้">
              <ActionForm action={retireQuestionAction} className="stack-sm">
                <input type="hidden" name="question_id" value={bank!.id} />
                <Field label="เหตุผล" htmlFor="rnote" name="note"><TextInput id="rnote" name="note" maxLength={300} /></Field>
                <FormMessage />
                <ConfirmSubmit title="เลิกใช้ข้อนี้?" description="ข้อนี้จะไม่ถูกเลือกในแบบประเมินใหม่ ผลและคำตอบเดิมยังเก็บไว้ครบ">เลิกใช้</ConfirmSubmit>
              </ActionForm>
            </Card>
          )}
        </div>
      </TwoCol>
    </Page>
  );
}

