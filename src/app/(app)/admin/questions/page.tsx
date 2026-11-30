import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady, requireReviewer } from "@/lib/question-bank/db";
import { FLAG_LABELS, type Flag } from "@/lib/question-bank/stats";
import { thDateTime } from "@/lib/format";
import { Card, StatCard, LinkButton } from "@/components/ui/core";
import { ProgressBar } from "@/components/ui/feedback";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { NotReady, QbTabs } from "./shared";
import { isAdmin } from "@/lib/auth";
import { autoReady, questionNeeds } from "@/lib/question-bank/auto-service";
import { Badge } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/forms";
import { AutoRunner } from "./auto-runner";
import { approveAllValidatedAction, decideScopeAction } from "./actions";

export const metadata: Metadata = { title: "คลังข้อสอบและการปรับเทียบ" };
// Automatic mode runs AI steps from this page (about a minute each).
export const maxDuration = 300;

export default async function QuestionBankOverview() {
  await requireReviewer();
  const header = <PageHeader title="คลังข้อสอบ" description="AI ช่วยออกข้อสอบ คนอนุมัติก่อนนักเรียนเห็น แล้วระบบดูผลจากคำตอบจริงเพื่อเสนอการปรับปรุง" />;
  if (!(await bankReady())) return <Page>{header}<NotReady /></Page>;
  const admin = createAdminClient();

  const [{ data: versions }, { data: bank }, { count: totalResponses }, { data: lastRun }, { count: openRecs }] = await Promise.all([
    admin.from("question_versions").select("id,status,difficulty"),
    admin.from("question_bank").select("id,current_version_id,is_retired"),
    admin.from("question_responses").select("id", { count: "exact", head: true }),
    admin.from("calibration_runs").select("id,finished_at,summary").eq("status", "completed").order("finished_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("calibration_recommendations").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  const vs = versions ?? [];
  const current = new Set((bank ?? []).filter((b) => !b.is_retired && b.current_version_id).map((b) => b.current_version_id));
  const active = vs.filter((v) => current.has(v.id) && v.status === "approved");
  const validated = vs.filter((v) => v.status === "validated").length;
  const needsReview = vs.filter((v) => v.status === "needs_review").length;
  const byD = [1, 2, 3, 4, 5].map((d) => active.filter((v) => v.difficulty === d).length);

  const { students, weeks } = await weeklyTrend(admin);
  const maxN = Math.max(1, ...weeks.map((w) => w.n));

  const { data: stats } = lastRun ? await admin.from("question_performance_statistics").select("question_version_id,flags,sample_tier,valid_responses").eq("run_id", lastRun.id) : { data: [] };
  const flagCount = new Map<Flag, number>();
  for (const s of stats ?? []) for (const f of s.flags as Flag[]) flagCount.set(f, (flagCount.get(f) ?? 0) + 1);
  const tierCount = (t: string) => (stats ?? []).filter((s) => s.sample_tier === t).length;

  return (
    <Page>
      {header}
      <QbTabs active="overview" />
      <AutoSection />
      <Card title="สิ่งที่ต้องทำตอนนี้">
        <div className="stack-sm">
          <TodoRow n={validated} text="ข้อสอบที่ผ่านการตรวจครบ รอคุณอนุมัติ" action={
            <ActionForm action={approveAllValidatedAction} className="row">
              <LinkButton href="/admin/questions/bank?status=validated" size="sm" variant="outline">ดูก่อน</LinkButton>
              <SubmitButton size="sm" pendingText="กำลังอนุมัติ">อนุมัติทั้งหมด</SubmitButton>
              <FormMessage />
            </ActionForm>
          } />
          <TodoRow n={needsReview} text="ข้อสอบที่ AI ไม่แน่ใจ ต้องให้คนดูทีละข้อ" action={<LinkButton href="/admin/questions/bank?status=needs_review" size="sm">ดูทีละข้อ</LinkButton>} />
          <TodoRow n={openRecs ?? 0} text="ข้อเสนอปรับปรุงข้อสอบจากผลจริง" action={<LinkButton href="/admin/questions/calibration" size="sm">ดูข้อเสนอ</LinkButton>} />
        </div>
      </Card>
      <Grid min={200}>
        <StatCard label="ข้อสอบที่นักเรียนใช้อยู่" value={active.length} />
        <StatCard label="คำตอบทั้งหมด" value={totalResponses ?? 0} />
        <StatCard label="นักเรียนที่ตอบ (8 สัปดาห์)" value={students} />
      </Grid>
      <Grid min={320}>
        <Card title="จำนวนข้อที่ใช้อยู่ แยกตามความยาก">
          <div className="stack-sm">
            {byD.map((n, i) => <ProgressBar key={i} label={`D${i + 1}`} value={n} max={Math.max(1, ...byD)} valueText={`${n} ข้อ`} size="sm" />)}
          </div>
        </Card>
        <Card title="ข้อที่ผลดูผิดปกติ" subtitle={lastRun ? `วิเคราะห์ล่าสุด ${thDateTime(lastRun.finished_at!)}` : "ยังไม่เคยวิเคราะห์"}>
          {!flagCount.size ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีข้อที่ถูกแจ้งเตือน (หรือข้อมูลยังไม่พอ)</p> : (
            <div className="stack-sm">
              {[...flagCount].sort((a, b) => b[1] - a[1]).map(([f, n]) => <div key={f} className="row" style={{ justifyContent: "space-between" }}><span className="sc-body-sm">{FLAG_LABELS[f]}</span><strong>{n}</strong></div>)}
            </div>
          )}
          <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ข้อมูลยังน้อย {tierCount("insufficient") + tierCount("preliminary")} ข้อ · ข้อมูลพอให้ปรับปรุง {tierCount("candidate") + tierCount("reliable")} ข้อ</p>
        </Card>
        <Card title="แนวโน้ม 8 สัปดาห์" subtitle="จำนวนคำตอบต่อสัปดาห์ และอัตราตอบถูกเฉลี่ย">
          <div className="stack-sm">
            {weeks.map((w) => <ProgressBar key={w.label} label={w.label} value={w.n} max={maxN} valueText={`${w.n} คำตอบ${w.acc != null ? ` · ถูก ${Math.round(w.acc * 100)}%` : ""}`} size="sm" tone="navy" />)}
          </div>
        </Card>
      </Grid>
    </Page>
  );
}

/** Aggregates only: unique students and weekly trend (no individual answers shown). */
async function weeklyTrend(admin: ReturnType<typeof createAdminClient>) {
  const now = Date.now();
  const since = new Date(now - 8 * 7 * 86400_000).toISOString();
  const { data: recent } = await admin.from("question_responses").select("user_id,created_at,is_correct,skipped").gte("created_at", since).limit(50000);
  const students = new Set((recent ?? []).map((r) => r.user_id)).size;
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = now - (8 - i) * 7 * 86400_000, end = start + 7 * 86400_000;
    const rows = (recent ?? []).filter((r) => { const t = new Date(r.created_at).getTime(); return t >= start && t < end; });
    const answered = rows.filter((r) => !r.skipped);
    return { label: new Date(start).toLocaleDateString("th-TH", { day: "numeric", month: "short" }), n: rows.length, acc: answered.length ? answered.filter((r) => r.is_correct).length / answered.length : null };
  });
  return { students, weeks };
}

function TodoRow({ n, text, action }: { n: number; text: ReactNode; action: ReactNode }) {
  return (
    <div className="row" style={{ justifyContent: "space-between" }}>
      <span className="row sc-body-sm" style={{ gap: 8 }}><strong style={{ fontSize: 18, minWidth: 24, color: n ? "var(--color-text-heading)" : "var(--color-text-muted)" }}>{n}</strong>{text}</span>
      {n ? action : <span className="sc-body-sm sc-muted">ไม่มีค้าง</span>}
    </div>
  );
}

/** Automatic mode: AI proposes scopes and writes questions; the admin approves. */
async function AutoSection() {
  if (!(await isAdmin())) return null;
  if (!(await autoReady())) {
    return <Alert tone="warning" title="เปิดโหมดอัตโนมัติ">รันไฟล์ SQL <code>20261130000014_question_bank_auto.sql</code> ใน Supabase SQL Editor หนึ่งครั้ง แล้วรีเฟรชหน้านี้</Alert>;
  }
  const admin = createAdminClient();
  const [{ data: proposed }, { data: skills }, needs] = await Promise.all([
    admin.from("learning_objectives").select("id,skill_id,proficiency_level,code,subskill_name_th,description_th,allowed_topics,excluded_topics,forbidden_terms").eq("proposal_status", "proposed").order("skill_id").order("proficiency_level").order("code"),
    admin.from("skills").select("id,name_th"),
    questionNeeds(admin),
  ]);
  const name = new Map((skills ?? []).map((s) => [s.id, s.name_th]));
  const bySkill = new Map<number, NonNullable<typeof proposed>>();
  for (const o of proposed ?? []) bySkill.set(o.skill_id, [...(bySkill.get(o.skill_id) ?? []), o]);
  const short = needs.filter((n) => n.total > 0);
  const missing = short.reduce((a, n) => a + n.total, 0);
  return (
    <>
      <Card title="ให้ AI ทำให้" subtitle="AI กำหนดขอบเขตเนื้อหาของทุกทักษะ (ระดับ 1-3) แล้วออกข้อสอบจนทุกแบบประเมินมีข้อพอ คุณแค่กดอนุมัติ นักเรียนเห็นเฉพาะสิ่งที่คุณอนุมัติแล้ว">
        <p className="sc-body-sm" style={{ margin: 0 }}>{missing ? `ตอนนี้ยังขาดข้อสอบ ${missing} ข้อ ใน ${short.length} แบบประเมิน` : "ทุกแบบประเมินที่เปิดอยู่มีข้อสอบพอแล้ว (นับรวมข้อที่รออนุมัติ)"}</p>
        <AutoRunner />
      </Card>
      {!!bySkill.size && (
        <Card title={`ขอบเขตเนื้อหาที่ AI เสนอ รอคุณอนุมัติ (${bySkill.size} ทักษะ)`} subtitle="AI จะออกข้อสอบได้เฉพาะหัวข้อในขอบเขตที่คุณอนุมัติ"
          action={bySkill.size > 1 ? <ActionForm action={decideScopeAction} className="row"><input type="hidden" name="skill_id" value="all" /><SubmitButton size="sm" name="decision" value="approve" pendingText="กำลังอนุมัติ">อนุมัติทั้งหมด</SubmitButton><FormMessage /></ActionForm> : undefined}>
          <div className="stack-sm">
            {[...bySkill].map(([skillId, list]) => (
              <div key={skillId} className="stack-sm" style={{ gap: 4, paddingBottom: 8, borderBottom: "1px solid var(--color-border)" }}>
                <ActionForm action={decideScopeAction} className="row" style={{ justifyContent: "space-between" }}>
                  <input type="hidden" name="skill_id" value={skillId} />
                  <span><strong>{name.get(skillId) ?? skillId}</strong> <span className="sc-body-sm sc-muted">{list.length} หัวข้อ · ระดับ {[...new Set(list.map((o) => o.proficiency_level))].join(", ")}</span></span>
                  <span className="row">
                    <SubmitButton size="sm" name="decision" value="approve" pendingText="กำลังบันทึก">อนุมัติ</SubmitButton>
                    <SubmitButton size="sm" variant="outline" name="decision" value="reject">ไม่ใช้</SubmitButton>
                  </span>
                  <FormMessage />
                </ActionForm>
                <details>
                  <summary className="sc-body-sm">ดูหัวข้อที่ AI เสนอ</summary>
                  <div className="stack-sm" style={{ marginTop: 8 }}>
                    {list.map((o) => (
                      <div key={o.id} className="sc-body-sm">
                        <div className="row" style={{ gap: 6 }}><Badge size="sm" tone="navy">ระดับ {o.proficiency_level}</Badge><strong>{o.subskill_name_th}</strong></div>
                        <p style={{ margin: "2px 0" }}>{o.description_th}</p>
                        <p className="sc-muted" style={{ margin: 0 }}><strong>ใช้ได้:</strong> {o.allowed_topics.join(", ")}</p>
                        {!!o.excluded_topics.length && <p className="sc-muted" style={{ margin: 0 }}><strong>นอกขอบเขต:</strong> {o.excluded_topics.join(", ")}</p>}
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
