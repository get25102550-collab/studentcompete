import type { Metadata } from "next";
import { Check, ListChecks, Sparkles, X } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { aiConfigured } from "@/lib/ai/gemini";
import { getOptionLists, KIND_LABEL, type EntryKind } from "@/lib/catalog/options";
import { Badge, Card, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ActionForm, Field, FormMessage, Select, SubmitButton, TextInput } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { decideEntry, proposeCatalogEntries } from "./actions";

export const metadata: Metadata = { title: "รายการตัวเลือก" };
export const maxDuration = 60;

const KINDS: EntryKind[] = ["career", "skill_goal", "comp_category", "skill"];

export default async function CatalogPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: entries }, lists, catalog] = await Promise.all([
    supabase.from("option_entries").select("*").order("created_at", { ascending: false }).limit(200),
    getOptionLists(),
    getCatalog(),
  ]);
  const pending = (entries ?? []).filter((e) => e.status === "pending");
  const decided = (entries ?? []).filter((e) => e.status !== "pending").slice(0, 15);
  const domains = new Map(catalog.domains.map((d) => [d.id, d.name_th]));
  const ready = aiConfigured();
  const sizes: Record<EntryKind, number> = { career: lists.careers.length, skill_goal: lists.skillGoals.length, comp_category: lists.compCategories.length, skill: catalog.skills.length };

  return (
    <Page>
      <PageHeader title="รายการตัวเลือก" eyebrow="ผู้ดูแลระบบ"
        description="ให้ AI เสนอรายการใหม่ในอาชีพที่สนใจ ทักษะที่อยากพัฒนา หมวดการแข่งขัน และคลังทักษะที่ใช้คำนวณความพร้อม AI ตรวจรายการซ้ำหรือคล้ายกับของเดิมทุกครั้ง และทุกรายการต้องผ่านการอนุมัติของคุณก่อนนักเรียนจะเห็น"
        actions={<LinkButton href="/admin" variant="ghost">กลับ</LinkButton>} />
      {!ready && <Alert tone="warning" title="ยังไม่ได้ตั้งค่า AI">เพิ่ม GEMINI_API_KEY ในตัวแปรสภาพแวดล้อมของเซิร์ฟเวอร์ก่อนใช้หน้านี้</Alert>}

      <Card title={<span className="inline-form"><Sparkles size={18} aria-hidden /> ให้ AI เสนอรายการใหม่</span>}
        subtitle="AI ดูจากการแข่งขันในระบบและสิ่งที่นักเรียนพิมพ์เองซึ่งยังไม่มีในรายการ รายการที่ซ้ำกับของเดิมจะถูกตัดออก ส่วนที่คล้ายจะมีป้ายเตือน">
        <ActionForm action={proposeCatalogEntries} className="stack">
          <div className="grid-2">
            <Field label="รายการ" name="kind" required>
              <Select name="kind" defaultValue="career" options={KINDS.map((k) => ({ value: k, label: `${KIND_LABEL[k]} (มี ${sizes[k]} รายการ)` }))} />
            </Field>
            <Field label="ทิศทางที่อยากได้" name="hint" optional hint="เช่น สายสุขภาพ, การแข่งขันด้านพลังงาน">
              <TextInput name="hint" maxLength={200} disabled={!ready} />
            </Field>
          </div>
          <FormMessage />
          <div><SubmitButton icon={Sparkles} disabled={!ready} pendingText="AI กำลังเสนอและตรวจรายการซ้ำ">ให้ AI เสนอ</SubmitButton></div>
        </ActionForm>
      </Card>

      <Card title={<span className="inline-form"><ListChecks size={18} aria-hidden /> รอการอนุมัติ</span>} subtitle={`${pending.length} รายการ · แก้คำได้ก่อนกดอนุมัติ`}>
        {!pending.length ? <EmptyState title="ยังไม่มีรายการรออนุมัติ" description="กดให้ AI เสนอด้านบนเพื่อเริ่ม" /> : pending.map((e) => (
          <ActionForm key={e.id} action={decideEntry} className="list-row" style={{ alignItems: "flex-start" }}>
            <input type="hidden" name="entry_id" value={e.id} />
            <div className="stack-sm" style={{ gap: 6, flex: "1 1 420px", minWidth: 0 }}>
              <div className="inline-form">
                <Badge size="sm" tone="neutral">{KIND_LABEL[e.kind as EntryKind]}</Badge>
                {e.kind === "skill" && e.domain_id && <Badge size="sm" tone="info">{`หมวด ${domains.get(e.domain_id)}`}</Badge>}
                {e.similar_to
                  ? <Badge size="sm" tone="warning">{`คล้ายกับ “${e.similar_to}” (${Math.round((e.similarity ?? 0) * 100)}%)`}</Badge>
                  : <Badge size="sm" tone="success">ไม่พบรายการซ้ำ</Badge>}
              </div>
              <div className="grid-2" style={{ gap: 8 }}>
                <TextInput name="value" defaultValue={e.value} maxLength={120} aria-label="ชื่อที่ใช้ในรายการ" />
                <TextInput name="label_en" defaultValue={e.label_en ?? ""} maxLength={120} aria-label="ชื่อภาษาอังกฤษ" />
              </div>
              {e.description && <span className="sc-body-sm sc-muted">{e.description}</span>}
              <span className="sc-body-sm sc-secondary">{e.reason}</span>
              <FormMessage />
            </div>
            <div className="inline-form">
              <SubmitButton size="sm" icon={Check} name="decision" value="approve" pendingText="กำลังบันทึก">อนุมัติ</SubmitButton>
              <SubmitButton size="sm" variant="ghost" icon={X} name="decision" value="reject">ไม่ใช้</SubmitButton>
            </div>
          </ActionForm>
        ))}
      </Card>

      {decided.length > 0 && (
        <Card title="ตัดสินล่าสุด" variant="muted">
          {decided.map((e) => (
            <div key={e.id} className="list-row">
              <span className="sc-body-sm"><strong>{e.value}</strong>{e.label_en && e.label_en !== e.value ? ` · ${e.label_en}` : ""} <span className="sc-muted">· {KIND_LABEL[e.kind as EntryKind]}</span></span>
              <Badge size="sm" tone={e.status === "approved" ? "success" : "neutral"}>{e.status === "approved" ? "อนุมัติแล้ว" : "ไม่ใช้"}</Badge>
            </div>
          ))}
        </Card>
      )}
    </Page>
  );
}
