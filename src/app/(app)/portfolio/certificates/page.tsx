import type { Metadata } from "next";
import { Download, ExternalLink, FileBadge, Plus } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { PORTFOLIO_TABS, signOwn } from "@/lib/data/portfolio";
import { thDate } from "@/lib/format";
import { Card, LinkTabs, Tag } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, FileInput, Checkbox, Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { ItemControls } from "@/components/portfolio/item-controls";
import { SkillCheckboxes } from "@/components/portfolio/skill-checkboxes";
import { createCertificate } from "../actions";

export const metadata: Metadata = { title: "ใบประกาศ · พอร์ตโฟลิโอ" };

export default async function Certificates() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ data: rows }, catalog, { data: ev }] = await Promise.all([
    supabase.from("certificates").select("*").eq("user_id", user.id).order("issued_on", { ascending: false, nullsFirst: false }),
    getCatalog(),
    supabase.from("skill_evidence").select("certificate_id,skill_id").eq("user_id", user.id).not("certificate_id", "is", null),
  ]);
  const urls = await signOwn((rows ?? []).map((r) => r.file_path));
  const skillName = new Map(catalog.skills.map((s) => [s.id, s.name_th]));
  return (
    <Page>
      <PageHeader title="ใบประกาศ" description="ใบประกาศนียบัตรจากคอร์สเรียน การอบรม หรือการแข่งขัน" />
      <LinkTabs tabs={PORTFOLIO_TABS} active="certificates" />
      <TwoCol side={400}>
        <Card title="รายการ">
          {!rows?.length ? <EmptyState icon={FileBadge} title="ยังไม่มีใบประกาศ" description="อัปโหลดไฟล์ PDF หรือรูปภาพ หรือใส่ลิงก์ตรวจสอบใบประกาศ" /> : rows.map((r) => (
            <div key={r.id} className="list-row" style={{ alignItems: "flex-start" }}>
              <div className="stack-sm" style={{ gap: 4, flex: "1 1 240px" }}>
                <strong>{r.title}</strong>
                <span className="sc-body-sm sc-secondary">{[r.issuer, r.issued_on && thDate(r.issued_on)].filter(Boolean).join(" · ")}</span>
                <div className="inline-form">
                  {r.file_path && urls.get(r.file_path) && <a className="sc-body-sm" href={urls.get(r.file_path)} target="_blank" rel="noopener noreferrer"><Download size={14} aria-hidden /> ไฟล์ใบประกาศ</a>}
                  {r.credential_url && <a className="sc-body-sm" href={r.credential_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden /> ตรวจสอบ</a>}
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{(ev ?? []).filter((e) => e.certificate_id === r.id).map((e) => <Tag key={e.skill_id}>{skillName.get(e.skill_id)}</Tag>)}</div>
              </div>
              <ItemControls table="certificates" id={r.id} isPublic={r.is_public} label={r.title} />
            </div>
          ))}
        </Card>
        <Card title="เพิ่มใบประกาศ">
          <ActionForm action={createCertificate} resetOnSuccess className="stack-sm">
            <Field label="ชื่อใบประกาศ" name="title" required><TextInput name="title" maxLength={160} /></Field>
            <div className="grid-2">
              <Field label="ผู้ออก" name="issuer" required><TextInput name="issuer" maxLength={160} /></Field>
              <Field label="วันที่ออก" name="issued_on" optional><TextInput name="issued_on" type="date" /></Field>
            </div>
            <Field label="ลิงก์ตรวจสอบ" name="credential_url" optional><TextInput name="credential_url" type="url" placeholder="https://" /></Field>
            <Field label="ไฟล์ใบประกาศ" name="file" optional hint="PDF, JPG, PNG หรือ WebP ไม่เกิน 10 MB"><FileInput name="file" accept="application/pdf,image/jpeg,image/png,image/webp" /></Field>
            <SkillCheckboxes catalog={catalog.domains} />
            <Checkbox name="is_public" label="แสดงในพอร์ตโฟลิโอสาธารณะ" />
            <FormMessage />
            <div><SubmitButton icon={Plus} pendingText="กำลังอัปโหลด">เพิ่ม</SubmitButton></div>
          </ActionForm>
        </Card>
      </TwoCol>
    </Page>
  );
}
