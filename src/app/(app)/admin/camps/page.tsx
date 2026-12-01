import type { Metadata } from "next";
import Link from "next/link";
import { Eye, EyeOff, FileText, Plus, Sparkles } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { thDate } from "@/lib/format";
import { aiConfigured } from "@/lib/ai/gemini";
import { campStatus } from "@/lib/data/camps";
import { Badge, Card, LinkButton, StatusBadge } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ActionForm, Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { importCampFromDoc, importCampFromUrl, setCampPublished } from "./actions";
import { DocImportForm } from "@/components/admin/doc-import";

export const metadata: Metadata = { title: "จัดการค่ายวิชาการ" };
// Reading a page and asking the AI can take a while.
export const maxDuration = 120;

type SP = { deleted?: string; published?: string; unpublished?: string; show?: string };

export default async function AdminCamps({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  await requireAdmin();
  const supabase = await createClient();
  const { data: all, error } = await supabase.from("camps")
    .select("id,title,organizer,category,deadline,starts_on,is_published,source_checked_at,created_at").order("created_at", { ascending: false });
  const drafts = (all ?? []).filter((c) => !c.is_published);
  const camps = sp.show === "drafts" ? drafts : sp.show === "published" ? (all ?? []).filter((c) => c.is_published) : (all ?? []);
  const tab = (value: string | undefined, label: string) => (
    <a href={value ? `/admin/camps?show=${value}` : "/admin/camps"} className="sc-chip" aria-current={sp.show === value ? "true" : undefined} style={{ textDecoration: "none" }}>{label}</a>
  );
  return (
    <Page>
      <PageHeader title="ค่ายวิชาการ" eyebrow="ผู้ดูแลระบบ" description="เพิ่ม แก้ไข ตรวจสอบ และเผยแพร่ค่ายวิชาการ นักเรียนจะเห็นเฉพาะค่ายที่เผยแพร่แล้ว"
        actions={<div className="inline-form"><LinkButton href="/admin/camps/new" icon={Plus}>เพิ่มค่าย</LinkButton><LinkButton href="/admin" variant="ghost">กลับ</LinkButton></div>} />
      {error && <Alert tone="warning" title="ยังไม่มีตารางค่ายในฐานข้อมูล">รันไฟล์ migration 20261201000018_academic_camps.sql ใน Supabase SQL Editor ก่อน แล้วรีเฟรชหน้านี้</Alert>}
      {sp.deleted && <Alert tone="success">ลบค่ายแล้ว</Alert>}
      {sp.published && <Alert tone="success">เผยแพร่ค่ายแล้ว</Alert>}
      {sp.unpublished && <Alert tone="success">ซ่อนค่ายแล้ว (กลับเป็นฉบับร่าง)</Alert>}
      <Card title={<span className="inline-form"><Sparkles size={18} aria-hidden /> นำเข้าจากลิงก์ด้วย AI</span>}>
        <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>วางลิงก์ประกาศรับสมัครค่าย AI จะอ่านหน้าเว็บแล้วกรอกข้อมูลให้เป็นฉบับร่าง คุณตรวจสอบกับเว็บไซต์ทางการก่อนกดเผยแพร่</p>
        {aiConfigured() ? (
          <ActionForm action={importCampFromUrl} className="stack-sm">
            <Field label="ลิงก์ประกาศรับสมัคร" name="url" required><TextInput name="url" type="url" placeholder="https://" /></Field>
            <FormMessage />
            <div><SubmitButton pendingText="AI กำลังอ่านหน้าเว็บ" variant="secondary">ให้ AI กรอกข้อมูล</SubmitButton></div>
          </ActionForm>
        ) : <Alert tone="info">AI ยังไม่พร้อมใช้งาน เพิ่มค่ายด้วยตนเองได้จากปุ่ม “เพิ่มค่าย”</Alert>}
      </Card>
      {aiConfigured() && (
        <Card title={<span className="inline-form"><FileText size={18} aria-hidden /> นำเข้าจากไฟล์ PDF หรือข้อความด้วย AI</span>}
          subtitle="อัปโหลดไฟล์ประกาศหรือโปสเตอร์ หรือวางข้อความยาว ๆ ที่คัดลอกมา AI จะกรอกข้อมูลให้เป็นฉบับร่าง คุณตรวจสอบก่อนกดเผยแพร่">
          <DocImportForm action={importCampFromDoc} what="ค่าย" />
        </Card>
      )}
      <Card title="ค่ายทั้งหมด" subtitle={`${all?.length ?? 0} รายการ · ฉบับร่างรอตรวจ ${drafts.length} รายการ`}>
        <div className="row" aria-label="แสดง">{tab(undefined, "ทั้งหมด")}{tab("drafts", `ฉบับร่าง (${drafts.length})`)}{tab("published", "เผยแพร่แล้ว")}</div>
        {!camps.length ? <EmptyState title="ยังไม่มีค่าย" primary={<LinkButton href="/admin/camps/new" size="sm">เพิ่มค่าย</LinkButton>} /> : camps.map((c) => (
          <div key={c.id} className="list-row">
            <div className="stack-sm" style={{ gap: 2, minWidth: 0 }}>
              <Link href={`/admin/camps/${c.id}`}><strong>{c.title}</strong></Link>
              <span className="sc-body-sm sc-muted">{c.organizer} · {c.category}{c.deadline ? ` · ปิดรับ ${thDate(c.deadline)}` : ""}{c.starts_on ? ` · ค่าย ${thDate(c.starts_on)}` : ""}{c.source_checked_at ? ` · ตรวจสอบ ${thDate(c.source_checked_at)}` : ""}</span>
            </div>
            <div className="inline-form">
              {c.is_published && <StatusBadge status={campStatus(c)} size="sm" />}
              <Badge tone={c.is_published ? "success" : "neutral"} size="sm">{c.is_published ? "เผยแพร่" : "ฉบับร่าง"}</Badge>
              <form action={setCampPublished}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="publish" value={c.is_published ? "0" : "1"} />
                <button type="submit" className={`sc-btn sc-btn--sm ${c.is_published ? "sc-btn--ghost" : "sc-btn--outline"}`}>
                  {c.is_published ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}{c.is_published ? "ซ่อน" : "อนุมัติและเผยแพร่"}
                </button>
              </form>
            </div>
          </div>
        ))}
      </Card>
    </Page>
  );
}
