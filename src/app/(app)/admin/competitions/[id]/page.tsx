import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trash2 } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { getOptionLists } from "@/lib/catalog/options";
import { Card, LinkButton } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { ConfirmSubmit } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { CompetitionForm } from "../../competition-form";
import { deleteCompetition } from "../../actions";
import { SkillSuggestions } from "../../skill-suggestions";
import { aiConfigured } from "@/lib/ai/gemini";
import { SocialPostCard } from "../../social-post-card";
import type { SocialPostInput } from "@/lib/competitions/social-post";

export const metadata: Metadata = { title: "แก้ไขการแข่งขัน" };

export default async function EditCompetition({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; imported?: string; ribbon?: string; h?: string; t?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireAdmin();
  const [catalog, lists] = await Promise.all([getCatalog(), getOptionLists()]);
  if (id === "new") {
    return (
      <Page narrow>
        <PageHeader title="เพิ่มการแข่งขัน" actions={<LinkButton href="/admin" variant="ghost">กลับ</LinkButton>} />
        <Card><CompetitionForm catalog={catalog.domains} categories={lists.compCategories} /></Card>
      </Page>
    );
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: c }, { data: reqs }, { data: suggestions }] = await Promise.all([
    supabase.from("competitions").select("*").eq("id", id).maybeSingle(),
    supabase.from("competition_requirements").select("skill_id,required_level").eq("competition_id", id),
    supabase.from("competition_skill_suggestions").select("*").eq("competition_id", id).eq("status", "pending").order("created_at"),
  ]);
  if (!c) notFound();
  return (
    <Page narrow>
      <PageHeader title={c.title} eyebrow="แก้ไขการแข่งขัน" actions={<div className="inline-form"><LinkButton href={`/competitions/${id}`} variant="outline">ดูหน้าที่นักเรียนเห็น</LinkButton><LinkButton href="/admin" variant="ghost">กลับ</LinkButton></div>} />
      {sp.saved && <Alert tone="success">สร้างการแข่งขันแล้ว{suggestions?.length ? " AI เสนอทักษะที่แนะนำไว้ด้านล่าง กดอนุมัติเพื่อใช้คำนวณความพร้อม" : ""}</Alert>}
      {sp.imported && <Alert tone="info" title="สร้างฉบับร่างจากข้อมูลที่ AI ดึงมาแล้ว">ยังไม่เผยแพร่ ตรวจสอบทุกช่องกับเว็บไซต์ทางการ ใส่วันที่ตรวจสอบ แล้วจึงติ๊ก “เผยแพร่”</Alert>}
      <SkillSuggestions competitionId={id} suggestions={suggestions ?? []} current={new Map((reqs ?? []).map((r) => [r.skill_id, r.required_level]))} catalog={catalog.domains} aiReady={aiConfigured()} />
      <Card><CompetitionForm key={(reqs ?? []).map((r) => `${r.skill_id}:${r.required_level}`).join(",")} c={c} reqs={reqs ?? []} catalog={catalog.domains} categories={lists.compCategories} /></Card>
      <SocialPostCard c={c as unknown as SocialPostInput} sp={{ ribbon: sp.ribbon, h: sp.h, t: sp.t }} />
      <Card title="ลบการแข่งขัน" variant="muted">
        <p className="sc-body-sm sc-secondary" style={{ marginTop: 0 }}>บุ๊กมาร์กของนักเรียนจะหายไป ทีมที่ผูกกับการแข่งขันนี้จะยังอยู่แต่ไม่มีการแข่งขันกำกับ</p>
        <form action={deleteCompetition}><input type="hidden" name="id" value={id} /><ConfirmSubmit icon={Trash2} title="ลบการแข่งขันนี้?" confirmLabel="ลบถาวร">ลบ</ConfirmSubmit></form>
      </Card>
    </Page>
  );
}
