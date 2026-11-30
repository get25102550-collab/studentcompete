import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Clock, ListChecks, Info } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { thDateTime } from "@/lib/format";
import { Card, Ico, StatusBadge } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { ActionForm, Field, FormMessage, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { SkillLevelBadge } from "@/components/ui/skill";
import { startAttempt, submitPractical } from "../actions";

export const metadata: Metadata = { title: "แบบประเมิน" };

export default async function AssessmentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data: a } = await supabase.from("assessments").select("*").eq("id", Number(id)).maybeSingle();
  if (!a) notFound();
  const { byId } = await getCatalog();
  const skill = byId.get(a.skill_id);
  const { data: rubric } = await supabase.from("rubric_versions").select("version,descriptors").eq("skill_id", a.skill_id).eq("is_current", true).single();
  const desc = (rubric?.descriptors ?? {}) as Record<string, { can_do: string }>;

  if (a.kind === "practical") {
    const { data: subs } = await supabase.from("practical_submissions").select("id,status,reviewed_level,reviewer_notes,created_at,link_url").eq("user_id", user.id).eq("assessment_id", a.id).order("created_at", { ascending: false });
    return (
      <Page narrow>
        <PageHeader eyebrow={skill?.name_th} title={a.title} description="งานปฏิบัติใช้ยืนยันความสามารถจริง ผู้ตรวจจะประเมินตามเกณฑ์ด้านล่างและบันทึกระดับเป็นผลการประเมินใหม่" />
        <Card title="โจทย์"><p style={{ margin: 0 }}>{a.task_brief}</p></Card>
        <Card title={`เกณฑ์การประเมิน (ฉบับ ${rubric?.version})`}>
          <div className="stack-sm">{[1, 2, 3, 4].map((l) => <div key={l} className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}><SkillLevelBadge level={l as 1} size="sm" /><span className="sc-body-sm">{desc[l]?.can_do}</span></div>)}</div>
        </Card>
        {subs?.some((s) => s.status === "submitted") ? (
          <Alert tone="info" title="ส่งงานแล้ว รอผู้ตรวจ">คุณจะได้รับการแจ้งเตือนเมื่อตรวจเสร็จ</Alert>
        ) : (
          <Card title="ส่งงาน">
            <ActionForm action={submitPractical} className="stack" resetOnSuccess>
              <input type="hidden" name="assessment_id" value={a.id} />
              <Field label="ลิงก์ผลงาน" htmlFor="link_url" name="link_url" hint="เช่น GitHub, Google Colab, Figma หรือวิดีโอ (ตั้งค่าให้ผู้มีลิงก์ดูได้)">
                <TextInput id="link_url" name="link_url" type="url" placeholder="https://" />
              </Field>
              <Field label="หรืออัปโหลดไฟล์" htmlFor="file" name="file" optional hint="PDF หรือรูปภาพ ไม่เกิน 10 MB">
                <input id="file" name="file" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="sc-body-sm" />
              </Field>
              <Field label="อธิบายแนวทางและสิ่งที่ยาก" htmlFor="reflection" name="reflection" required>
                <Textarea id="reflection" name="reflection" maxLength={3000} rows={5} />
              </Field>
              <FormMessage />
              <div><SubmitButton pendingText="กำลังส่ง">ส่งงานให้ผู้ตรวจ</SubmitButton></div>
            </ActionForm>
          </Card>
        )}
        {!!subs?.length && (
          <Card title="งานที่ส่งแล้ว">
            <div className="divided">
              {subs.map((s) => (
                <div key={s.id} style={{ padding: "10px 0" }} className="stack-sm">
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <span className="sc-body-sm">{thDateTime(s.created_at)}</span>
                    <StatusBadge status={s.status === "submitted" ? "pending" : s.status === "reviewed" ? "completed" : "declined"} label={s.status === "submitted" ? "รอตรวจ" : s.status === "reviewed" ? "ตรวจแล้ว" : "ส่งกลับให้แก้"} size="sm" />
                  </div>
                  {s.reviewed_level && <SkillLevelBadge level={s.reviewed_level as 1} size="sm" />}
                  {s.reviewer_notes && <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ความเห็นผู้ตรวจ: {s.reviewer_notes}</p>}
                </div>
              ))}
            </div>
          </Card>
        )}
      </Page>
    );
  }

  const { count } = await supabase.from("assessment_questions").select("id", { count: "exact", head: true }).eq("assessment_id", a.id);
  return (
    <Page narrow>
      <PageHeader eyebrow={skill?.name_th} title={a.title} description={a.description} />
      <TwoCol side={300}>
        <Card title="สิ่งที่แบบประเมินนี้วัด">
          <ul style={{ margin: 0, paddingLeft: 18 }} className="stack-sm">
            <li>ข้อความรู้: เข้าใจแนวคิดและหลักการของ{skill?.name_th}</li>
            <li>ข้อประยุกต์: อ่านสถานการณ์หรือโค้ดแล้วเลือกวิธีที่เหมาะสม</li>
          </ul>
          <Alert tone="warning" title="แบบทดสอบยืนยันได้สูงสุดระดับ 3">คะแนนสูงไม่ได้แปลว่ามีความสามารถเชิงปฏิบัติ ระดับ 4 ต้องมีงานปฏิบัติที่ผ่านการตรวจ</Alert>
        </Card>
        <Card>
          <div className="sc-meta" style={{ flexDirection: "column", gap: 8 }}>
            <span><Ico icon={ListChecks} size={14} />{count ?? 0} ข้อ</span>
            <span><Ico icon={Clock} size={14} />เวลาแนะนำ {a.time_limit_minutes} นาที</span>
            <span><Ico icon={Info} size={14} />เกณฑ์การประเมิน ฉบับ {rubric?.version}</span>
          </div>
          <form action={startAttempt}>
            <input type="hidden" name="assessment_id" value={a.id} />
            <SubmitStart />
          </form>
        </Card>
      </TwoCol>
    </Page>
  );
}

function SubmitStart() {
  return <button type="submit" className="sc-btn sc-btn--primary sc-btn--block">เริ่มทำแบบประเมิน</button>;
}
