import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, Mail, Plus, ShieldCheck, Sparkles, ListChecks, Tent, TrendingUp, Users } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { thDate } from "@/lib/format";
import { Badge, Card, LinkButton, StatCard } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { AiButton } from "@/components/ai/ai-button";
import { analyzeMissingSkills } from "./ai-actions";
import { competitionsMissingSkills } from "./ai-store";
import { loadVerifyState } from "@/lib/competitions/verify";

export const metadata: Metadata = { title: "ผู้ดูแลระบบ" };
// "Analyse all" runs several AI calls in one request.
export const maxDuration = 120;

type EngagementSummary = { active: { today: number; d7: number; d30: number }; returned: { eligible: number; n: number }; d7: { eligible: number; n: number } };

/** Headline Active Users / retention numbers; details live on /admin/usage. Null when the migration or server key is missing. */
async function engagementSummary(): Promise<EngagementSummary | null> {
  try {
    const { data, error } = await createAdminClient().rpc("admin_engagement_stats");
    return error ? null : (data as unknown as EngagementSummary);
  } catch {
    return null;
  }
}

/** Competitions whose data disagrees with their poster or links (or lacks what they show). Null when unavailable. */
async function verifyProblems(): Promise<number | null> {
  try {
    const { results, approvals } = await loadVerifyState(createAdminClient());
    return Object.values(results).filter((r) => !approvals[r.id] && (r.status === "mismatch" || r.status === "missing")).length;
  } catch {
    return null;
  }
}

const nf = new Intl.NumberFormat("th-TH");
const rate = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "–");

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const sp = await searchParams;
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: comps }, { count }, { count: imports }, { count: entries }, missing, { data: pendingSugg }] = await Promise.all([
    supabase.from("competitions").select("id,title,organizer,category,deadline,is_published,is_sample,source_checked_at").order("created_at", { ascending: false }),
    supabase.from("practical_submissions").select("id", { count: "exact", head: true }).eq("status", "submitted"),
    supabase.from("competition_imports").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("option_entries").select("id", { count: "exact", head: true }).eq("status", "pending"),
    competitionsMissingSkills(),
    supabase.from("competition_skill_suggestions").select("competition_id").eq("status", "pending"),
  ]);
  const [engagement, problems] = await Promise.all([engagementSummary(), verifyProblems()]);
  const { count: campDrafts } = await supabase.from("camps").select("id", { count: "exact", head: true }).eq("is_published", false);
  const pendingByComp = new Map<string, number>();
  for (const s of pendingSugg ?? []) pendingByComp.set(s.competition_id, (pendingByComp.get(s.competition_id) ?? 0) + 1);
  return (
    <Page>
      <PageHeader title="ผู้ดูแลระบบ" description="จัดการข้อมูลการแข่งขันที่ตรวจสอบแล้ว และตรวจงานปฏิบัติจริงตามเกณฑ์"
        actions={<div className="inline-form"><LinkButton href="/admin/competitions/new" icon={Plus}>เพิ่มการแข่งขัน</LinkButton>
          <LinkButton href="/admin/verify" variant="outline" icon={ShieldCheck}>{`ตรวจข้อมูลกับโปสเตอร์${problems ? ` (ไม่ตรง ${problems})` : ""}`}</LinkButton>
          <LinkButton href="/admin/camps" variant="outline" icon={Tent}>ค่ายวิชาการ{campDrafts ? ` (${campDrafts})` : ""}</LinkButton>
          <LinkButton href="/admin/import" variant="outline" icon={Sparkles}>นำเข้าด้วย AI{imports ? ` (${imports})` : ""}</LinkButton>
          <LinkButton href="/admin/catalog" variant="outline" icon={ListChecks}>รายการตัวเลือก{entries ? ` (${entries})` : ""}</LinkButton>
          <LinkButton href="/admin/questions" variant="outline" icon={ListChecks}>คลังข้อสอบ AI</LinkButton>
          <LinkButton href="/admin/thai-rewrite" variant="outline" icon={Sparkles}>ปรับภาษาไทยด้วย AI</LinkButton>
          <LinkButton href="/admin/usage" variant="outline" icon={TrendingUp}>การใช้งานระบบ</LinkButton>
          <LinkButton href="/admin/email" variant="outline" icon={Mail}>อีเมลแจ้งเตือน</LinkButton>
          <LinkButton href="/admin/reviews" variant="outline" icon={ClipboardCheck}>ตรวจงาน{count ? ` (${count})` : ""}</LinkButton></div>} />
      {sp.deleted && <Alert tone="success">ลบการแข่งขันแล้ว</Alert>}
      {engagement && (
        <Card title={<span className="inline-form"><Users size={18} aria-hidden /> ผู้ใช้ที่กลับมาใช้งาน</span>}
          action={<LinkButton href="/admin/usage" variant="ghost" size="sm">ดูรายละเอียด</LinkButton>}>
          <Grid min={180} gap={12}>
            <StatCard label="Active 7 วัน" value={nf.format(engagement.active.d7)} caption={`วันนี้ ${nf.format(engagement.active.today)} · 30 วัน ${nf.format(engagement.active.d30)} คน`} />
            <StatCard label="สมัครแล้วกลับมาใช้" value={rate(engagement.returned.n, engagement.returned.eligible)} caption={`${nf.format(engagement.returned.n)} จาก ${nf.format(engagement.returned.eligible)} คน`} />
            <StatCard label="Retention 7 วัน" value={rate(engagement.d7.n, engagement.d7.eligible)} caption={`${nf.format(engagement.d7.n)} จาก ${nf.format(engagement.d7.eligible)} คน`} />
          </Grid>
        </Card>
      )}
      <Alert tone="info" title="ข้อมูลการแข่งขันต้องมาจากแหล่งจริง">เพิ่มเฉพาะการแข่งขันที่ตรวจสอบกับเว็บไซต์ผู้จัดแล้ว รายการ “ตัวอย่าง” มีไว้ทดสอบในเครื่องเท่านั้น และไม่ควรมีใน production</Alert>
      <Card title={<span className="inline-form"><Sparkles size={18} aria-hidden /> ทักษะที่การแข่งขันต้องใช้</span>}
        subtitle={`ยังไม่มีทักษะและยังไม่เคยวิเคราะห์ ${missing.length} รายการ · มีคำแนะนำจาก AI รออนุมัติ ${pendingByComp.size} รายการ`}>
        <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ให้ AI อ่านรายละเอียดการแข่งขันที่ยังไม่มีทักษะ แล้วเสนอทักษะและระดับที่ควรมี (ครั้งละ 8 รายการ) นักเรียนจะเห็นเป็น “AI แนะนำ” ทันที และจะกลายเป็นทักษะทางการเมื่อคุณกดอนุมัติในหน้าของแต่ละการแข่งขัน</p>
        {missing.length > 0 && <AiButton action={analyzeMissingSkills} variant="primary">{`ให้ AI วิเคราะห์ (${Math.min(8, missing.length)} จาก ${missing.length} รายการ)`}</AiButton>}
      </Card>
      <Card title="การแข่งขันทั้งหมด" subtitle={`${comps?.length ?? 0} รายการ`}>
        {!comps?.length ? <EmptyState title="ยังไม่มีการแข่งขัน" primary={<LinkButton href="/admin/competitions/new" size="sm">เพิ่มการแข่งขัน</LinkButton>} /> : comps.map((c) => (
          <div key={c.id} className="list-row">
            <div className="stack-sm" style={{ gap: 2 }}>
              <Link href={`/admin/competitions/${c.id}`}><strong>{c.title}</strong></Link>
              <span className="sc-body-sm sc-muted">{c.organizer} · {c.category}{c.deadline ? ` · ปิดรับ ${thDate(c.deadline)}` : ""}{c.source_checked_at ? ` · ตรวจสอบ ${thDate(c.source_checked_at)}` : ""}</span>
            </div>
            <div className="inline-form">
              {pendingByComp.get(c.id) ? <Link href={`/admin/competitions/${c.id}#ai-skills`}><Badge tone="info" size="sm">{`AI แนะนำ ${pendingByComp.get(c.id)} ทักษะ รออนุมัติ`}</Badge></Link> : null}
              {c.is_sample && <Badge tone="warning" size="sm">ตัวอย่าง</Badge>}
              <Badge tone={c.is_published ? "success" : "neutral"} size="sm">{c.is_published ? "เผยแพร่" : "ฉบับร่าง"}</Badge>
            </div>
          </div>
        ))}
      </Card>
    </Page>
  );
}
