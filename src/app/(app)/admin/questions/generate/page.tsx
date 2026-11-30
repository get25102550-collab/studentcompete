import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady, requireReviewer } from "@/lib/question-bank/db";
import { aiConfigured, AI_FAILURE_TEXT } from "@/lib/ai/gemini";
import { getCatalog } from "@/lib/data/skills";
import { DIFFICULTY_LABELS } from "@/lib/question-bank/types";
import { thDateTime } from "@/lib/format";
import { Card, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ActionForm, Field, FormMessage, Select, SubmitButton } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { dismissRequestAction, generateQuestionsAction } from "../actions";
import { NotReady, QbTabs } from "../shared";

export const metadata: Metadata = { title: "สร้างข้อสอบด้วย AI" };

export default async function GeneratePage({ searchParams }: { searchParams: Promise<{ objective?: string; d?: string; n?: string; req?: string }> }) {
  await requireReviewer();
  const sp = await searchParams;
  const header = <PageHeader title="สร้างข้อสอบด้วย AI" description="AI ออกข้อสอบได้เฉพาะในขอบเขตของจุดประสงค์ที่เลือก แล้วทุกข้อผ่านการตรวจ 8 ขั้น ข้อที่ผ่านยังต้องให้คนอนุมัติก่อนนักเรียนจะเห็น" />;
  if (!(await bankReady())) return <Page>{header}<NotReady /></Page>;
  const admin = createAdminClient();
  const { byId } = await getCatalog();
  const [{ data: objectives }, { data: requests }, { data: log }] = await Promise.all([
    admin.from("learning_objectives").select("*").eq("is_active", true).order("skill_id").order("proficiency_level").order("code"),
    admin.from("question_generation_requests").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(50),
    admin.from("calibration_audit_logs").select("created_at,entity_id,details").eq("action", "generate_questions").order("created_at", { ascending: false }).limit(10),
  ]);
  const objs = objectives ?? [];
  const selected = objs.find((o) => String(o.id) === sp.objective) ?? objs[0];
  const oById = new Map(objs.map((o) => [o.id, o]));

  return (
    <Page>
      {header}
      <QbTabs active="generate" />
      {!aiConfigured() && <Alert tone="warning">{AI_FAILURE_TEXT.not_configured}</Alert>}
      {!objs.length ? <EmptyState title="ยังไม่มีจุดประสงค์การเรียนรู้" description="กำหนดขอบเขตเนื้อหาก่อนในแท็บกรอบสมรรถนะ" primary={<LinkButton href="/admin/questions/framework" size="sm">ไปกรอบสมรรถนะ</LinkButton>} /> : (
        <TwoCol side={420}>
          <Card title="ข้อกำหนดของข้อสอบ">
            <ActionForm action={generateQuestionsAction} className="stack">
              {sp.req && <input type="hidden" name="request_id" value={sp.req} />}
              <Field label="ทักษะ / ระดับ / ทักษะย่อย / จุดประสงค์" htmlFor="objective_id" name="objective_id" required>
                <Select id="objective_id" name="objective_id" defaultValue={selected?.id} options={objs.map((o) => ({ value: o.id, label: `${byId.get(o.skill_id)?.name_th ?? o.skill_id} · ระดับ ${o.proficiency_level} · ${o.code} ${o.subskill_name_th}` }))} />
              </Field>
              <Field label="ระดับความยาก (ภายในระดับความสามารถเดียวกัน)" htmlFor="difficulty" name="difficulty" required>
                <Select id="difficulty" name="difficulty" defaultValue={sp.d ?? "3"} options={[1, 2, 3, 4, 5].map((d) => ({ value: d, label: `D${d} ${DIFFICULTY_LABELS[d as 1].th}: ${DIFFICULTY_LABELS[d as 1].how}` }))} />
              </Field>
              <Field label="จำนวนข้อ" htmlFor="count" name="count" required hint="ครั้งละ 1-8 ข้อ ใช้ AI 2 ครั้ง (สร้าง + ตรวจ) นับรวมในโควตา 30 ครั้งต่อชั่วโมง">
                <Select id="count" name="count" defaultValue={sp.n ? String(Math.min(8, Number(sp.n))) : "5"} options={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: n, label: `${n} ข้อ` }))} />
              </Field>
              <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ประเภท: ปรนัยตัวเลือกเดียว (4 ตัวเลือก) ให้คะแนนอัตโนมัติ</p>
              <FormMessage />
              <div><SubmitButton pendingText="กำลังสร้างและตรวจ (ประมาณ 30-60 วินาที)">สร้างและตรวจข้อสอบ</SubmitButton></div>
            </ActionForm>
          </Card>
          <div className="stack">
            {selected && (
              <Card title={`ขอบเขตที่อนุมัติ: ${selected.code}`} subtitle={selected.description_th}>
                <p className="sc-body-sm" style={{ margin: 0 }}><strong>ใช้ได้:</strong> {selected.allowed_topics.join(", ")}</p>
                {!!selected.excluded_topics.length && <p className="sc-body-sm" style={{ margin: 0 }}><strong>ห้ามใช้:</strong> {selected.excluded_topics.join(", ")}</p>}
                {!!selected.forbidden_terms.length && <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>คำที่ถ้าพบในข้อสอบจะถูกปฏิเสธทันที: {selected.forbidden_terms.map((t) => t.trim()).join(", ")}</p>}
              </Card>
            )}
            <Card title="แบบประเมินที่ข้อสอบไม่พอ" subtitle="เกิดขึ้นเมื่อนักเรียนเริ่มแบบประเมินแล้วคลังเติม blueprint ไม่ครบ">
              {!requests?.length ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ไม่มี</p> : (
                <div className="divided">
                  {requests.map((r) => (
                    <div key={r.id} className="list-row">
                      <div className="stack-sm" style={{ gap: 2 }}>
                        <strong className="sc-body-sm">{byId.get(r.skill_id)?.name_th} · ระดับ {r.proficiency_level} · D{r.difficulty} · ขาด {r.needed} ข้อ</strong>
                        <span className="sc-body-sm sc-muted">{r.objective_id ? oById.get(r.objective_id)?.code : ""} · {r.reason} · {thDateTime(r.created_at)}</span>
                      </div>
                      <div className="inline-form">
                        {r.objective_id && <LinkButton size="sm" href={`/admin/questions/generate?objective=${r.objective_id}&d=${r.difficulty}&n=${r.needed + 2}&req=${r.id}`}>สร้าง</LinkButton>}
                        <form action={dismissRequestAction}><input type="hidden" name="id" value={r.id} /><button className="sc-btn sc-btn--ghost sc-btn--sm" type="submit">ปิด</button></form>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card title="การสร้างล่าสุด">
              {!log?.length ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มี</p> : log.map((l, i) => {
                const d = l.details as { created?: number; validated?: number; needsReview?: number; rejected?: number; difficulty?: number };
                return <p key={i} className="sc-body-sm" style={{ margin: 0 }}>{thDateTime(l.created_at)} · {oById.get(Number(l.entity_id))?.code ?? l.entity_id} D{d.difficulty}: สร้าง {d.created}, ผ่าน {d.validated}, ให้คนตรวจ {d.needsReview}, ไม่ผ่าน {d.rejected}</p>;
              })}
            </Card>
          </div>
        </TwoCol>
      )}
    </Page>
  );
}
