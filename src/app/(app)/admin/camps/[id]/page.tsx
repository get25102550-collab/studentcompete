import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trash2 } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, LinkButton } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { ConfirmSubmit } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { CampForm } from "../camp-form";
import { deleteCamp } from "../actions";

export const metadata: Metadata = { title: "แก้ไขค่ายวิชาการ" };

export default async function EditCamp({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; imported?: string; exists?: string; needcheck?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireAdmin();
  if (id === "new") {
    return (
      <Page narrow>
        <PageHeader title="เพิ่มค่ายวิชาการ" actions={<LinkButton href="/admin/camps" variant="ghost">กลับ</LinkButton>} />
        <Card><CampForm /></Card>
      </Page>
    );
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: c } = await supabase.from("camps").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  return (
    <Page narrow>
      <PageHeader title={c.title} eyebrow="แก้ไขค่ายวิชาการ" actions={<div className="inline-form"><LinkButton href={`/camps/${id}`} variant="outline">ดูหน้าที่นักเรียนเห็น</LinkButton><LinkButton href="/admin/camps" variant="ghost">กลับ</LinkButton></div>} />
      {sp.saved && <Alert tone="success">สร้างค่ายแล้ว{c.is_published ? "" : " ยังเป็นฉบับร่าง ติ๊ก “เผยแพร่” เมื่อพร้อม"}</Alert>}
      {sp.imported && <Alert tone="info" title="สร้างฉบับร่างจากข้อมูลที่ AI อ่านมาแล้ว">ยังไม่เผยแพร่ ตรวจสอบทุกช่องกับเว็บไซต์ทางการ ใส่วันที่ตรวจสอบ แล้วจึงติ๊ก “เผยแพร่”</Alert>}
      {sp.exists && <Alert tone="info">ลิงก์นี้มีในระบบอยู่แล้ว นี่คือค่ายเดิม</Alert>}
      {sp.needcheck && <Alert tone="warning">ใส่วันที่ตรวจสอบกับแหล่งทางการก่อนเผยแพร่</Alert>}
      <Card><CampForm key={c.updated_at} c={c} /></Card>
      <Card title="ลบค่าย" variant="muted">
        <p className="sc-body-sm sc-secondary" style={{ marginTop: 0 }}>ค่ายจะหายจากรายการ และรายการที่นักเรียนบันทึกไว้จะหายไปด้วย</p>
        <form action={deleteCamp}><input type="hidden" name="id" value={id} /><ConfirmSubmit icon={Trash2} title="ลบค่ายนี้?" confirmLabel="ลบถาวร">ลบ</ConfirmSubmit></form>
      </Card>
    </Page>
  );
}
