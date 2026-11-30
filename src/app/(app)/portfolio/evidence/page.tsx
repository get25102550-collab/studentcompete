import type { Metadata } from "next";
import { Award, Download, ExternalLink, Plus } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { PORTFOLIO_TABS, signOwn } from "@/lib/data/portfolio";
import { relative } from "@/lib/format";
import { Badge, Card, LinkTabs } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, FileInput, Checkbox, Field, FormMessage, Select, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";

import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { ItemControls } from "@/components/portfolio/item-controls";
import { createEvidence } from "../actions";

export const metadata: Metadata = { title: "หลักฐานพิสูจน์ทักษะ · พอร์ตโฟลิโอ" };
const KIND_LABEL: Record<string, string> = { project: "โครงงาน", certificate: "ใบประกาศ", competition: "การแข่งขัน", practical_task: "งานปฏิบัติจริง", other: "อื่น ๆ" };
const KIND_OPTS = [{ value: "project", label: "โครงงาน" }, { value: "certificate", label: "ใบประกาศ" }, { value: "competition", label: "การแข่งขัน" }, { value: "other", label: "อื่น ๆ" }];

export default async function Evidence() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ data: rows }, catalog] = await Promise.all([
    supabase.from("skill_evidence").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    getCatalog(),
  ]);
  const urls = await signOwn((rows ?? []).map((r) => r.file_path));
  const skills = catalog.skills;
  const groups = skills.map((s) => ({ s, items: (rows ?? []).filter((r) => r.skill_id === s.id) })).filter((g) => g.items.length);
  return (
    <Page>
      <PageHeader title="หลักฐานพิสูจน์ทักษะ" description="หลักฐานที่แสดงว่าคุณใช้ทักษะนั้นจริง หลักฐานไม่เปลี่ยนระดับที่ประเมินโดยอัตโนมัติ แต่ช่วยให้ผู้อื่นเห็นที่มาของทักษะ" />
      <LinkTabs tabs={PORTFOLIO_TABS} active="evidence" />
      <TwoCol side={400}>
        <div className="stack">
          {!groups.length ? <Card><EmptyState icon={Award} title="ยังไม่มีหลักฐานพิสูจน์ทักษะ" description="เพิ่มหลักฐานจากฟอร์มด้านข้าง หรือเลือกทักษะตอนเพิ่มโครงงาน ใบประกาศ หรือการแข่งขัน" /></Card> : groups.map(({ s, items }) => (
            <Card key={s.id} title={s.name_th} subtitle={`${items.length} หลักฐาน`}>
              {items.map((r) => (
                <div key={r.id} className="list-row" style={{ alignItems: "flex-start" }}>
                  <div className="stack-sm" style={{ gap: 4, flex: "1 1 240px" }}>
                    <span className="inline-form"><Badge size="sm" tone="outline">{KIND_LABEL[r.kind]}</Badge><strong className="sc-body-sm">{r.title}</strong></span>
                    {r.description && <span className="sc-body-sm sc-secondary">{r.description}</span>}
                    <span className="inline-form sc-body-sm">
                      {r.url && <a href={r.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden /> ลิงก์</a>}
                      {r.file_path && urls.get(r.file_path) && <a href={urls.get(r.file_path)} target="_blank" rel="noopener noreferrer"><Download size={14} aria-hidden /> ไฟล์</a>}
                      <span className="sc-muted">{relative(r.created_at)}</span>
                    </span>
                  </div>
                  <ItemControls table="skill_evidence" id={r.id} isPublic={r.is_public} label={r.title} />
                </div>
              ))}
            </Card>
          ))}
        </div>
        <Card title="เพิ่มหลักฐาน">
          <ActionForm action={createEvidence} resetOnSuccess className="stack-sm">
            <Field label="ทักษะ" name="skill_id" required><Select name="skill_id" placeholder="เลือกทักษะ" options={skills.map((s) => ({ value: s.id, label: s.name_th }))} /></Field>
            <Field label="ประเภท" name="kind" required><Select name="kind" options={KIND_OPTS} defaultValue="other" /></Field>
            <Field label="ชื่อหลักฐาน" name="title" required><TextInput name="title" maxLength={160} /></Field>
            <Field label="คำอธิบาย" name="description" optional hint="อธิบายว่าคุณใช้ทักษะนี้อย่างไร"><Textarea name="description" rows={3} maxLength={1000} /></Field>
            <Field label="ลิงก์" name="url" optional><TextInput name="url" type="url" placeholder="https://" /></Field>
            <Field label="ไฟล์" name="file" optional hint="PDF หรือรูปภาพ ไม่เกิน 10 MB"><FileInput name="file" accept="application/pdf,image/jpeg,image/png,image/webp" /></Field>
            <Checkbox name="is_public" label="แสดงในพอร์ตโฟลิโอสาธารณะ" />
            <FormMessage />
            <div><SubmitButton icon={Plus}>เพิ่มหลักฐาน</SubmitButton></div>
          </ActionForm>
        </Card>
      </TwoCol>
    </Page>
  );
}
