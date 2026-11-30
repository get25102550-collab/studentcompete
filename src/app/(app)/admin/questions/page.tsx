import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady, requireReviewer } from "@/lib/question-bank/db";
import { FLAG_LABELS, type Flag } from "@/lib/question-bank/stats";
import { thDateTime } from "@/lib/format";
import { Card, StatCard, LinkButton } from "@/components/ui/core";
import { Alert, ProgressBar } from "@/components/ui/feedback";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { NotReady, QbTabs } from "./shared";

export const metadata: Metadata = { title: "คลังข้อสอบและการปรับเทียบ" };

export default async function QuestionBankOverview() {
  await requireReviewer();
  const header = <PageHeader title="คลังข้อสอบและการปรับเทียบ" description="สร้างข้อสอบด้วย AI ภายในขอบเขตที่อนุมัติ ตรวจก่อนเผยแพร่ วิเคราะห์ผลจากคำตอบจริง และปรับปรุงโดยมีคนอนุมัติทุกครั้ง" />;
  if (!(await bankReady())) return <Page>{header}<NotReady /></Page>;
  const admin = createAdminClient();

  const [{ data: versions }, { data: bank }, { count: totalResponses }, { data: lastRun }, { count: openRecs }, { count: openRequests }] = await Promise.all([
    admin.from("question_versions").select("id,status,difficulty"),
    admin.from("question_bank").select("id,current_version_id,is_retired"),
    admin.from("question_responses").select("id", { count: "exact", head: true }),
    admin.from("calibration_runs").select("id,finished_at,summary").eq("status", "completed").order("finished_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("calibration_recommendations").select("id", { count: "exact", head: true }).eq("status", "open"),
    admin.from("question_generation_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  const vs = versions ?? [];
  const current = new Set((bank ?? []).filter((b) => !b.is_retired && b.current_version_id).map((b) => b.current_version_id));
  const active = vs.filter((v) => current.has(v.id) && v.status === "approved");
  const pending = vs.filter((v) => v.status === "validated" || v.status === "needs_review");
  const byD = [1, 2, 3, 4, 5].map((d) => active.filter((v) => v.difficulty === d).length);

  const { students, weeks } = await weeklyTrend(admin);
  const maxN = Math.max(1, ...weeks.map((w) => w.n));

  const { data: stats } = lastRun ? await admin.from("question_performance_statistics").select("question_version_id,flags,sample_tier,valid_responses").eq("run_id", lastRun.id) : { data: [] };
  const flagCount = new Map<Flag, number>();
  for (const s of stats ?? []) for (const f of s.flags as Flag[]) flagCount.set(f, (flagCount.get(f) ?? 0) + 1);
  const validTotal = (stats ?? []).reduce((s, x) => s + x.valid_responses, 0);
  const tierCount = (t: string) => (stats ?? []).filter((s) => s.sample_tier === t).length;

  return (
    <Page>
      {header}
      <QbTabs active="overview" />
      {!!openRequests && <Alert tone="warning" title={`มีแบบประเมินที่ข้อสอบไม่พอ ${openRequests} รายการ`} action={<LinkButton href="/admin/questions/generate" size="sm">ไปสร้างข้อสอบ</LinkButton>}>นักเรียนเริ่มแบบประเมินมาตรฐานไม่ได้จนกว่าคลังจะมีข้อสอบครบตาม blueprint</Alert>}
      <Grid min={200}>
        <StatCard label="ข้อสอบที่ใช้งานอยู่" value={active.length} caption={`ทั้งหมด ${vs.length} เวอร์ชัน`} />
        <StatCard label="รอคนตรวจ/อนุมัติ" value={pending.length} caption="ยังไม่เข้าแบบประเมิน" />
        <StatCard label="คำตอบทั้งหมด" value={totalResponses ?? 0} caption={`ใช้วิเคราะห์ได้ ${validTotal} (รอบล่าสุด)`} />
        <StatCard label="นักเรียนที่ตอบ (8 สัปดาห์)" value={students} />
        <StatCard label="ข้อเสนอปรับเทียบที่รอตัดสิน" value={openRecs ?? 0} />
      </Grid>
      <Grid min={320}>
        <Card title="การกระจายความยากของข้อที่ใช้งาน">
          <div className="stack-sm">
            {byD.map((n, i) => <ProgressBar key={i} label={`D${i + 1}`} value={n} max={Math.max(1, ...byD)} valueText={`${n} ข้อ`} size="sm" />)}
          </div>
        </Card>
        <Card title="ข้อที่ต้องตรวจจากสถิติ" subtitle={lastRun ? `วิเคราะห์ล่าสุด ${thDateTime(lastRun.finished_at!)}` : "ยังไม่เคยวิเคราะห์"}>
          {!flagCount.size ? <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีข้อที่ถูกแจ้งเตือน (หรือข้อมูลยังไม่พอ)</p> : (
            <div className="stack-sm">
              {[...flagCount].sort((a, b) => b[1] - a[1]).map(([f, n]) => <div key={f} className="row" style={{ justifyContent: "space-between" }}><span className="sc-body-sm">{FLAG_LABELS[f]}</span><strong>{n}</strong></div>)}
            </div>
          )}
          <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ข้อมูลไม่พอ {tierCount("insufficient")} · เบื้องต้น {tierCount("preliminary")} · พร้อมปรับเทียบ {tierCount("candidate") + tierCount("reliable")} ข้อ</p>
          <Link href="/admin/questions/calibration" className="sc-body-sm">ไปศูนย์ปรับเทียบ</Link>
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
