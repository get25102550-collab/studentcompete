import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Trophy } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { PORTFOLIO_TABS } from "@/lib/data/portfolio";
import { thDate } from "@/lib/format";
import { Card, LinkTabs, Tag } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, Checkbox, Field, FormMessage, Select, SubmitButton, TextInput } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { ItemControls } from "@/components/portfolio/item-controls";
import { SkillCheckboxes } from "@/components/portfolio/skill-checkboxes";
import { createEntry } from "../actions";

export const metadata: Metadata = { title: "ประวัติการแข่งขัน · พอร์ตโฟลิโอ" };

export default async function History() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ data: rows }, catalog, { data: comps }, { data: ev }] = await Promise.all([
    supabase.from("competition_entries").select("*").eq("user_id", user.id).order("entered_on", { ascending: false, nullsFirst: false }),
    getCatalog(),
    supabase.from("competitions").select("id,title").eq("is_published", true).order("title"),
    supabase.from("skill_evidence").select("competition_entry_id,skill_id").eq("user_id", user.id).not("competition_entry_id", "is", null),
  ]);
  const skillName = new Map(catalog.skills.map((s) => [s.id, s.name_th]));
  return (
    <Page>
      <PageHeader title="ประวัติการแข่งขัน" description="การแข่งขันที่คุณเคยเข้าร่วม ทั้งในและนอก StudentCompete" />
      <LinkTabs tabs={PORTFOLIO_TABS} active="history" />
      <TwoCol side={400}>
        <Card title="รายการ">
          {!rows?.length ? <EmptyState icon={Trophy} title="ยังไม่มีประวัติการแข่งขัน" description="บันทึกการแข่งขันที่เคยเข้าร่วม แม้ยังไม่ได้รางวัลก็เป็นหลักฐานการพัฒนาได้" /> : rows.map((r) => (
            <div key={r.id} className="list-row" style={{ alignItems: "flex-start" }}>
              <div className="stack-sm" style={{ gap: 4, flex: "1 1 240px" }}>
                <strong>{r.competition_id ? <Link href={`/competitions/${r.competition_id}`}>{r.competition_name}</Link> : r.competition_name}</strong>
                <span className="sc-body-sm sc-secondary">{[r.entered_on && thDate(r.entered_on), r.team_name && `ทีม ${r.team_name}`, r.result].filter(Boolean).join(" · ") || "ไม่ได้ระบุรายละเอียด"}</span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{(ev ?? []).filter((e) => e.competition_entry_id === r.id).map((e) => <Tag key={e.skill_id}>{skillName.get(e.skill_id)}</Tag>)}</div>
              </div>
              <ItemControls table="competition_entries" id={r.id} isPublic={r.is_public} label={r.competition_name} />
            </div>
          ))}
        </Card>
        <Card title="เพิ่มประวัติ">
          <ActionForm action={createEntry} resetOnSuccess className="stack-sm">
            <Field label="ชื่อการแข่งขัน" name="competition_name" required><TextInput name="competition_name" maxLength={200} /></Field>
            <Field label="เชื่อมกับการแข่งขันในระบบ" name="competition_id" optional><Select name="competition_id" placeholder="ไม่เชื่อม" options={(comps ?? []).map((c) => ({ value: c.id, label: c.title }))} /></Field>
            <div className="grid-2">
              <Field label="วันที่เข้าร่วม" name="entered_on" optional><TextInput name="entered_on" type="date" /></Field>
              <Field label="ชื่อทีม" name="team_name" optional><TextInput name="team_name" maxLength={120} /></Field>
            </div>
            <Field label="ผลการแข่งขัน" name="result" optional><TextInput name="result" maxLength={160} placeholder="เช่น รอบชิงชนะเลิศ, รางวัลรองชนะเลิศ" /></Field>
            <SkillCheckboxes catalog={catalog.domains} />
            <Checkbox name="is_public" label="แสดงในพอร์ตโฟลิโอสาธารณะ" />
            <FormMessage />
            <div><SubmitButton icon={Plus}>บันทึก</SubmitButton></div>
          </ActionForm>
        </Card>
      </TwoCol>
    </Page>
  );
}
