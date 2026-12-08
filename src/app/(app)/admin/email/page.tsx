import type { Metadata } from "next";
import { Eye, Mail, Send } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE_URL } from "@/lib/env";
import { thDateTime } from "@/lib/format";
import { Badge, Card } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ActionForm, Checkbox, Field, FormMessage, Select, SubmitButton, Textarea, TextInput } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { KIND_LABEL, type EmailKind } from "@/lib/email/templates";
import { sampleEmails } from "@/lib/email/samples";
import { emailConfigured } from "@/lib/email/send";
import { PREF_FOR } from "@/lib/email/jobs";
import { publishAnnouncement, sendInterestTeamsNow, sendSamplesToMe } from "./actions";

export const metadata: Metadata = { title: "อีเมลแจ้งเตือน" };
// Sending an announcement to every student runs inside the request.
export const maxDuration = 300;

const AUDIENCE = [
  { value: "all", label: "ทุกคน" }, { value: "high_school", label: "นักเรียนมัธยม" }, { value: "university", label: "นักศึกษามหาวิทยาลัย" },
];
const AUDIENCE_TH: Record<string, string> = Object.fromEntries(AUDIENCE.map((a) => [a.value, a.label]));
const SCHEDULE: Record<EmailKind, string> = {
  announcement: "เมื่อแอดมินกดส่งจากหน้านี้",
  daily_digest: "ทุกวัน 09:00 น. เฉพาะคนที่มีรายการใหม่ตรงความสนใจ",
  team_invitation: "ทันทีที่มีคนเชิญ · ทีมใหม่ที่หาสมาชิกรวมในสรุปรายวัน",
  assessment_reminder: "ทุกวันอาทิตย์ 09:00 น.",
  team_reminder: "ทุกวัน 14:00 น. เฉพาะคนที่บันทึกงานแข่งแต่ยังไม่มีทีม (คนละไม่เกิน 1 ฉบับทุก 10 วัน)",
  saved_team: "ทันทีที่มีคนตั้งทีมสำหรับงานที่บันทึกไว้ · ส่งซ้ำที่พลาดตอน 09:00 น.",
  portfolio_invite: "ทุกวัน 17:00 น. วันละไม่เกิน 25 คน เฉพาะคนที่พอร์ตโฟลิโอยังไม่เป็นสาธารณะ (คนละไม่เกิน 1 ฉบับทุก 2 สัปดาห์ ไม่ส่งใน 3 วันแรก)",
  referral_invite: "ทุกวัน 18:00 น. วันละไม่เกิน 20 คน (คนละไม่เกิน 1 ฉบับทุก 45 วัน ไม่ส่งในสัปดาห์แรก และหยุดเมื่อชวนสำเร็จครบ 3 คน)",
};
const PREF_COL = PREF_FOR;

const daysAgoISO = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export default async function AdminEmailPage() {
  await requireAdmin();
  const db = createAdminClient();
  const weekAgo = daysAgoISO(7);
  const [{ data: prefs, error: missing }, { data: history }, { data: recent }] = await Promise.all([
    db.from("email_preferences").select("*"),
    db.from("email_announcements").select("*").order("created_at", { ascending: false }).limit(20),
    db.from("email_log").select("kind,status").gte("created_at", weekAgo).limit(20000),
  ]);
  const total = prefs?.length ?? 0;
  const optedIn = (k: EmailKind) => (prefs ?? []).filter((p) => p[PREF_COL[k]]).length;
  const sentWeek = (k: string) => (recent ?? []).filter((r) => r.kind === k && r.status === "sent").length;
  const failedWeek = (recent ?? []).filter((r) => r.status === "failed").length;
  const samples = sampleEmails(SITE_URL);

  return (
    <Page>
      <PageHeader title="อีเมลแจ้งเตือน" description="ส่งประกาศถึงนักเรียน ดูตัวอย่างอีเมลอัตโนมัติ และสถิติการส่ง" />
      {missing && <Alert tone="warning" title="ยังไม่ได้รัน migration อีเมล">รันไฟล์ 20261202000022_email_notifications.sql ใน Supabase SQL Editor ก่อนใช้งานหน้านี้</Alert>}
      {!emailConfigured() && <Alert tone="info" title="ยังไม่ได้เชื่อมบริการส่งอีเมล">ตั้งค่า RESEND_API_KEY และ EMAIL_FROM ใน Vercel แล้ว deploy ใหม่ ระหว่างนี้ระบบจะไม่ส่งอีเมลใด ๆ (ดูตัวอย่างได้ด้านล่าง)</Alert>}
      {failedWeek > 0 && <Alert tone="warning">{`7 วันที่ผ่านมามีอีเมลส่งไม่สำเร็จ ${failedWeek} ฉบับ ตรวจสอบโดเมนและโควตาใน Resend`}</Alert>}

      <Card title={`อีเมล ${Object.keys(KIND_LABEL).length} ประเภท`} subtitle={`ผู้ใช้ที่มีการตั้งค่าอีเมล ${total} คน`}>
        <div className="list-reset divided">
          {(Object.keys(KIND_LABEL) as EmailKind[]).map((k) => (
            <div key={k} className="list-row">
              <div className="stack-sm" style={{ gap: 2 }}>
                <strong>{KIND_LABEL[k]}</strong>
                <span className="sc-body-sm sc-muted">{SCHEDULE[k]}</span>
              </div>
              <div className="inline-form">
                <Badge size="sm">{`เปิดรับ ${optedIn(k)} คน`}</Badge>
                <Badge size="sm" tone="info">{`ส่ง 7 วัน ${sentWeek(k)}`}</Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card id="compose" title="ส่งประกาศ" subtitle="ส่งถึงนักเรียนที่เปิดรับ “ประกาศจากทีมงาน” และแสดงในหน้าการแจ้งเตือนด้วย">
        <ActionForm action={publishAnnouncement} className="stack">
          <Field label="หัวข้ออีเมล" name="subject" required><TextInput name="subject" maxLength={150} /></Field>
          <Field label="เนื้อหา" name="body" required hint="เว้นบรรทัดว่างเพื่อขึ้นย่อหน้าใหม่ ลิงก์ที่ขึ้นต้นด้วย https:// จะกดได้"><Textarea name="body" rows={8} maxLength={8000} /></Field>
          <div className="grid-2">
            <Field label="ลิงก์ปุ่ม" name="link_url" optional><TextInput name="link_url" type="url" placeholder="https://studentcompete.online/..." /></Field>
            <Field label="ข้อความบนปุ่ม" name="link_label" optional><TextInput name="link_label" maxLength={40} placeholder="ดูรายละเอียด" /></Field>
          </div>
          <Field label="ส่งถึง" name="audience"><Select name="audience" options={AUDIENCE} defaultValue="all" /></Field>
          <Field label="ยืนยัน" name="confirm"><Checkbox name="confirm" label="ฉันตรวจเนื้อหาแล้ว และต้องการส่งถึงนักเรียนจริง" /></Field>
          <FormMessage />
          <div className="inline-form">
            <SubmitButton icon={Send} pendingText="กำลังส่ง" name="mode" value="send">ส่งประกาศ</SubmitButton>
            <SubmitButton variant="outline" icon={Mail} name="mode" value="test">ส่งทดสอบถึงตัวเองก่อน</SubmitButton>
          </div>
        </ActionForm>
      </Card>

      <Card title="ทีมเปิดรับสมาชิกที่ตรงกับความสนใจ" subtitle="ส่งอัตโนมัติทันทีที่มีคนตั้งทีม และทุกวัน 09:00 สำหรับทีมที่ยังไม่ได้แจ้ง">
        <div className="stack-sm">
          <p className="sc-body-sm sc-muted">ส่งให้นักเรียนที่งานแข่งของทีมตรงกับความสนใจในโปรไฟล์ ไม่ส่งซ้ำทีมเดิม ไม่ส่งให้คนที่บันทึกงานแข่งไว้ (ได้อีเมลแยกแล้ว) หรือมีทีมในงานแข่งนั้นแล้ว</p>
          <ActionForm action={sendInterestTeamsNow}>
            <FormMessage />
            <SubmitButton variant="outline" size="sm" icon={Send} pendingText="กำลังส่ง">ส่งตอนนี้สำหรับทีมที่ยังไม่ได้แจ้ง</SubmitButton>
          </ActionForm>
        </div>
      </Card>

      <Card title="ตัวอย่างอีเมล" subtitle="ข้อมูลในตัวอย่างเป็นข้อมูลสมมติ">
        <div className="stack">
          {(Object.keys(samples) as EmailKind[]).map((k) => (
            <details key={k}>
              <summary style={{ cursor: "pointer" }}><strong>{KIND_LABEL[k]}</strong> <span className="sc-body-sm sc-muted">· {samples[k].subject}</span></summary>
              <iframe title={KIND_LABEL[k]} srcDoc={samples[k].html} sandbox="" data-no-translate
                style={{ width: "100%", height: 640, border: "1px solid var(--color-border)", borderRadius: 8, marginTop: 10, background: "#fff" }} />
            </details>
          ))}
          <ActionForm action={sendSamplesToMe}>
            <FormMessage />
            <SubmitButton variant="outline" size="sm" icon={Eye} pendingText="กำลังส่ง">ส่งตัวอย่างทั้ง 4 แบบถึงอีเมลของฉัน</SubmitButton>
          </ActionForm>
        </div>
      </Card>

      <Card title="ประกาศที่ส่งแล้ว">
        {!history?.length ? <EmptyState icon={Mail} title="ยังไม่เคยส่งประกาศ" /> : history.map((h) => (
          <div key={h.id} className="list-row">
            <div className="stack-sm" style={{ gap: 2 }}>
              <strong data-no-translate>{h.subject}</strong>
              <span className="sc-body-sm sc-muted">{`${thDateTime(h.created_at)} · ${AUDIENCE_TH[h.audience] ?? h.audience}`}</span>
            </div>
            <div className="inline-form">
              <Badge size="sm" tone={h.status === "sent" ? "success" : h.status === "failed" ? "error" : "neutral"}>{h.status === "sent" ? "ส่งแล้ว" : h.status === "failed" ? "ไม่สำเร็จ" : "กำลังส่ง"}</Badge>
              <Badge size="sm">{`${h.sent_count}/${h.recipient_count} คน`}</Badge>
              {h.failed_count > 0 && <Badge size="sm" tone="warning">{`ไม่สำเร็จ ${h.failed_count}`}</Badge>}
            </div>
          </div>
        ))}
      </Card>
    </Page>
  );
}
