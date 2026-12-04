import type { Metadata } from "next";
import { ExternalLink, FolderOpen, Plus } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { PORTFOLIO_TABS, signOwn } from "@/lib/data/portfolio";
import { thDate } from "@/lib/format";
import { Card, LinkTabs, Tag } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, FileInput, Checkbox, Field, FormMessage, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { ItemControls } from "@/components/portfolio/item-controls";
import { SkillCheckboxes } from "@/components/portfolio/skill-checkboxes";
import { createProject } from "../actions";

export const metadata: Metadata = { title: "โครงงาน · พอร์ตโฟลิโอ" };

export default async function Projects() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ data: rows }, catalog, { data: ev }] = await Promise.all([
    supabase.from("projects").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    getCatalog(),
    supabase.from("skill_evidence").select("project_id,skill_id").eq("user_id", user.id).not("project_id", "is", null),
  ]);
  const urls = await signOwn((rows ?? []).map((r) => r.image_path));
  const skillName = new Map(catalog.skills.map((s) => [s.id, s.name_th]));

  return (
    <Page>
      <PageHeader title="โครงงาน" description="ผลงานที่คุณทำ พร้อมบทบาท ลิงก์ และทักษะที่ใช้" />
      <LinkTabs tabs={PORTFOLIO_TABS} active="projects" />
      <TwoCol side={400}>
        <div className="stack">
          {!rows?.length ? <Card><EmptyState icon={FolderOpen} title="ยังไม่มีโครงงาน" description="เพิ่มโครงงานแรกจากฟอร์มด้านข้าง" /></Card> : rows.map((r) => (
            <Card key={r.id} as="article" title={r.title} subtitle={[r.role, r.started_on && `${thDate(r.started_on)}${r.ended_on ? ` – ${thDate(r.ended_on)}` : ""}`].filter(Boolean).join(" · ") || undefined}
              footer={<ItemControls table="projects" id={r.id} isPublic={r.is_public} label={r.title} />}>
              <div className="stack-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.image_path && urls.get(r.image_path) && <img src={urls.get(r.image_path)} alt={`ภาพประกอบโครงงาน ${r.title}`} className="thumb" loading="lazy" />}
                {r.description && <p data-no-translate className="sc-body-sm" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{r.description}</p>}
                {r.url && <a href={r.url} target="_blank" rel="noopener noreferrer" className="sc-body-sm" style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><ExternalLink size={14} aria-hidden />ดูผลงาน</a>}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{(ev ?? []).filter((e) => e.project_id === r.id).map((e) => <Tag key={e.skill_id}>{skillName.get(e.skill_id)}</Tag>)}</div>
              </div>
            </Card>
          ))}
        </div>
        <Card title="เพิ่มโครงงาน">
          <ActionForm action={createProject} resetOnSuccess className="stack-sm">
            <Field label="ชื่อโครงงาน" name="title" required><TextInput name="title" maxLength={160} /></Field>
            <Field label="บทบาทของคุณ" name="role" optional><TextInput name="role" maxLength={120} placeholder="เช่น หัวหน้าทีม, นักพัฒนา" /></Field>
            <Field label="รายละเอียด" name="description" optional><Textarea name="description" rows={4} maxLength={3000} /></Field>
            <Field label="ลิงก์ผลงาน" name="url" optional><TextInput name="url" type="url" placeholder="https://" /></Field>
            <div className="grid-2">
              <Field label="เริ่ม" name="started_on" optional><TextInput name="started_on" type="date" /></Field>
              <Field label="สิ้นสุด" name="ended_on" optional><TextInput name="ended_on" type="date" /></Field>
            </div>
            <Field label="รูปภาพ" name="image" optional hint="JPG, PNG หรือ WebP ไม่เกิน 10 MB"><FileInput name="image" accept="image/jpeg,image/png,image/webp" /></Field>
            <SkillCheckboxes catalog={catalog.domains} />
            <Checkbox name="is_public" label="แสดงในพอร์ตโฟลิโอสาธารณะ" />
            <FormMessage />
            <div><SubmitButton icon={Plus} pendingText="กำลังบันทึก">เพิ่มโครงงาน</SubmitButton></div>
          </ActionForm>
        </Card>
      </TwoCol>
    </Page>
  );
}
