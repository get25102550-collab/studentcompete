import type { Metadata } from "next";
import { Medal, Plus } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PORTFOLIO_TABS } from "@/lib/data/portfolio";
import { thDate } from "@/lib/format";
import { Card, LinkTabs } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { ActionForm, Checkbox, Field, FormMessage, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { ItemControls } from "@/components/portfolio/item-controls";
import { createAchievement } from "../actions";

export const metadata: Metadata = { title: "สอบแข่งขัน · พอร์ตโฟลิโอ" };

export default async function Achievements() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data: rows } = await supabase.from("achievements").select("*").eq("user_id", user.id).order("awarded_on", { ascending: false, nullsFirst: false });
  return (
    <Page>
      <PageHeader title="สอบแข่งขัน" description="การสอบแข่งขันที่วัดด้วยข้อสอบ เช่น โอลิมปิกวิชาการ สอบชิงทุน และรางวัลที่ได้" />
      <LinkTabs tabs={PORTFOLIO_TABS} active="achievements" />
      <TwoCol side={400}>
        <Card title="รายการ">
          {!rows?.length ? <EmptyState icon={Medal} title="ยังไม่มีผลสอบแข่งขันที่บันทึกไว้" description="เพิ่มผลสอบแข่งขันจากฟอร์มด้านข้าง" /> : rows.map((r) => (
            <div key={r.id} className="list-row" style={{ alignItems: "flex-start" }}>
              <div className="stack-sm" style={{ gap: 4, flex: "1 1 240px" }}>
                <strong>{r.title}</strong>
                <span className="sc-body-sm sc-secondary">{[r.issuer, r.awarded_on && thDate(r.awarded_on)].filter(Boolean).join(" · ")}</span>
                {r.description && <span data-no-translate className="sc-body-sm" style={{ whiteSpace: "pre-wrap" }}>{r.description}</span>}
              </div>
              <ItemControls table="achievements" id={r.id} isPublic={r.is_public} label={r.title} />
            </div>
          ))}
        </Card>
        <Card title="เพิ่มผลสอบแข่งขัน">
          <ActionForm action={createAchievement} resetOnSuccess className="stack-sm">
            <Field label="ชื่อการสอบแข่งขันหรือรางวัล" name="title" required><TextInput name="title" maxLength={160} /></Field>
            <div className="grid-2">
              <Field label="ผู้มอบ" name="issuer" optional><TextInput name="issuer" maxLength={160} /></Field>
              <Field label="วันที่" name="awarded_on" optional><TextInput name="awarded_on" type="date" /></Field>
            </div>
            <Field label="รายละเอียด" name="description" optional><Textarea name="description" rows={3} maxLength={1000} /></Field>
            <Checkbox name="is_public" label="แสดงในพอร์ตโฟลิโอสาธารณะ" />
            <FormMessage />
            <div><SubmitButton icon={Plus}>เพิ่ม</SubmitButton></div>
          </ActionForm>
        </Card>
      </TwoCol>
    </Page>
  );
}
