import type { Metadata } from "next";
import Link from "next/link";
import { Check, ExternalLink, FileText, Globe, Link2, Search, Sparkles, X } from "@/components/ui/icons";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/data/skills";
import { thDate } from "@/lib/format";
import { aiConfigured } from "@/lib/ai/gemini";
import type { CleanSuggestions, ExtractedCompetition } from "@/lib/ai/competitions";
import { COMP_FORMAT_LABEL, EDU_LABEL, FORMAT_LABEL } from "@/lib/options";
import { Badge, Card, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ActionForm, Field, FormMessage, Select, SubmitButton, TextInput } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { approveImport, importCompetitionFromDoc, importFromUrl, rejectImport, searchAndImport } from "../ai-actions";
import { DocImportForm } from "@/components/admin/doc-import";

export const metadata: Metadata = { title: "นำเข้าการแข่งขันด้วย AI" };
// Searching and reading several pages can take a while.
export const maxDuration = 120;

const ERR: Record<string, string> = {
  gone: "รายการนี้ถูกตัดสินไปแล้ว",
  incomplete: "ข้อมูลไม่พอสร้างการแข่งขัน (ต้องมีชื่อและผู้จัด) ไม่อนุมัติรายการนี้ แล้วเพิ่มเองจากหน้าผู้ดูแล",
  save: "บันทึกไม่สำเร็จ ข้อมูลบางช่องอาจไม่ผ่านเงื่อนไข ลองเพิ่มเองจากหน้าผู้ดูแล",
  nourl: "ใส่ลิงก์เว็บไซต์ทางการหรือหน้ารับสมัคร (ขึ้นต้นด้วย https://) ก่อนอนุมัติ",
};

const SOURCE_LABEL = (kind: string, query: string | null) =>
  kind === "search" ? `ค้นหา: ${query}` : kind === "file" ? `ไฟล์: ${query}` : kind === "text" ? "จากข้อความที่วาง" : "จากลิงก์";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: imports }, { data: comps }, catalog] = await Promise.all([
    supabase.from("competition_imports").select("*").in("status", ["pending", "failed"]).order("created_at", { ascending: false }).limit(40),
    supabase.from("competitions").select("id,title,official_url"),
    getCatalog(),
  ]);
  const pending = (imports ?? []).filter((i) => i.status === "pending");
  const failed = (imports ?? []).filter((i) => i.status === "failed");
  const ready = aiConfigured();
  const dupOf = (f: ExtractedCompetition["fields"]) => (comps ?? []).find((c) => (!!c.official_url && c.official_url.replace(/\/$/, "") === f.official_url.replace(/\/$/, "")) || c.title.trim().toLowerCase() === f.title.trim().toLowerCase());

  return (
    <Page>
      <PageHeader title="นำเข้าการแข่งขันด้วย AI" eyebrow="ผู้ดูแลระบบ"
        description="ให้ AI ค้นหาการแข่งขันจากเว็บไซต์อื่น หรืออ่านจากลิงก์ ไฟล์ PDF หรือข้อความที่คุณวาง แล้วกรอกข้อมูลให้ ทุกรายการต้องผ่านการอนุมัติของคุณก่อน และจะถูกสร้างเป็นฉบับร่างที่ยังไม่เผยแพร่"
        actions={<LinkButton href="/admin" variant="ghost">กลับ</LinkButton>} />
      {!ready && <Alert tone="warning" title="ยังไม่ได้ตั้งค่า AI">เพิ่ม GEMINI_API_KEY ในตัวแปรสภาพแวดล้อมของเซิร์ฟเวอร์ก่อนใช้หน้านี้</Alert>}
      {sp.error && <Alert tone="error">{ERR[sp.error] ?? "ดำเนินการไม่สำเร็จ"}</Alert>}

      <div className="grid-2">
        <Card title={<span className="inline-form"><Search size={18} aria-hidden /> ค้นหาอัตโนมัติ</span>} subtitle="AI ค้นจาก Google แล้วเปิดอ่านหน้าทางการของแต่ละรายการ (สูงสุด 5 รายการ ใช้เวลาประมาณ 30–60 วินาที)">
          <ActionForm action={searchAndImport} className="stack">
            <Field label="หัวข้อ" name="query" required hint="เช่น AI, hackathon, หุ่นยนต์, ออกแบบ, ธุรกิจ, วิทยาศาสตร์">
              <TextInput name="query" maxLength={200} placeholder="การแข่งขัน AI และ data science" disabled={!ready} />
            </Field>
            <Field label="สำหรับ" name="level">
              <Select name="level" defaultValue="any" options={[{ value: "any", label: "มัธยมและมหาวิทยาลัย" }, { value: "high_school", label: "นักเรียนมัธยม" }, { value: "university", label: "นักศึกษามหาวิทยาลัย" }]} />
            </Field>
            <FormMessage />
            <div><SubmitButton icon={Sparkles} disabled={!ready} pendingText="AI กำลังค้นหาและอ่านหน้าเว็บ">ค้นหาด้วย AI</SubmitButton></div>
          </ActionForm>
        </Card>
        <Card title={<span className="inline-form"><Link2 size={18} aria-hidden /> จากลิงก์</span>} subtitle="วางลิงก์ประกาศการแข่งขันจากเว็บไซต์ผู้จัดหรือแพลตฟอร์มอื่น AI จะอ่านแล้วกรอกข้อมูลให้">
          <ActionForm action={importFromUrl} className="stack" resetOnSuccess>
            <Field label="ลิงก์หน้าการแข่งขัน" name="url" required>
              <TextInput name="url" type="url" placeholder="https://" icon={Globe} disabled={!ready} />
            </Field>
            <FormMessage />
            <div><SubmitButton icon={Sparkles} disabled={!ready} pendingText="AI กำลังอ่านหน้าเว็บ">ดึงข้อมูล</SubmitButton></div>
          </ActionForm>
        </Card>
      </div>
      <Card title={<span className="inline-form"><FileText size={18} aria-hidden /> จากไฟล์ PDF หรือข้อความ</span>} subtitle="อัปโหลดไฟล์ประกาศหรือโปสเตอร์ หรือวางข้อความยาว ๆ ที่คัดลอกมา AI จะอ่านแล้วกรอกข้อมูลให้รออนุมัติด้านล่าง">
        <DocImportForm action={importCompetitionFromDoc} disabled={!ready} what="การแข่งขัน" />
      </Card>

      <Card title="รอการอนุมัติ" subtitle={`${pending.length} รายการ · ตรวจสอบกับลิงก์ต้นทางก่อนอนุมัติ ข้อมูลจาก AI อาจผิดพลาดได้`}>
        {!pending.length ? <EmptyState title="ยังไม่มีรายการรออนุมัติ" description="ค้นหา วางลิงก์ อัปโหลดไฟล์ หรือวางข้อความด้านบนเพื่อเริ่ม" /> : pending.map((i) => {
          const f = i.data as unknown as ExtractedCompetition["fields"];
          const s = i.skill_suggestions as unknown as CleanSuggestions;
          const dup = dupOf(f);
          return (
            <article key={i.id} className="list-row" style={{ alignItems: "flex-start" }}>
              <div className="stack-sm" style={{ gap: 6, flex: "1 1 420px", minWidth: 0 }}>
                <div className="inline-form">
                  <strong>{f.title}</strong>
                  <Badge size="sm">{f.category}</Badge>
                  <Badge size="sm" tone="neutral">{SOURCE_LABEL(i.source_kind, i.query)}</Badge>
                  {dup && <Badge size="sm" tone="warning">อาจซ้ำกับ “{dup.title}”</Badge>}
                </div>
                <span className="sc-body-sm sc-secondary">
                  {f.organizer || "ไม่ระบุผู้จัด"} · {f.deadline ? `ปิดรับ ${thDate(f.deadline)}` : "ไม่พบวันปิดรับ"}{f.starts_on ? ` · แข่ง ${thDate(f.starts_on)}` : ""}
                  {" · "}{COMP_FORMAT_LABEL[f.format]}{f.team_size_max ? ` ${f.team_size_min ?? 1}–${f.team_size_max} คน` : ""} · {FORMAT_LABEL[f.location_type]}{f.location ? ` (${f.location})` : ""}
                  {" · "}{f.eligibility_levels.map((l) => EDU_LABEL[l]).join(", ")}
                </span>
                {f.description && <p className="sc-body-sm" style={{ margin: 0 }}>{f.description}</p>}
                {(s?.skills?.length || s?.newSkills?.length) ? (
                  <div className="inline-form" style={{ gap: 6 }}>
                    <span className="sc-body-sm sc-muted">AI แนะนำทักษะ:</span>
                    {s.skills.map((x) => <Badge key={x.skill_id} size="sm" tone="success">{catalog.byId.get(x.skill_id)?.name_th} · ระดับ {x.required_level}</Badge>)}
                    {s.newSkills.map((x) => <Badge key={x.new_name_en} size="sm" tone="info">ใหม่: {x.new_name_th} · ระดับ {x.required_level}</Badge>)}
                  </div>
                ) : null}
                <span className="sc-body-sm">
                  {i.source_url && <a href={i.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-form" style={{ display: "inline-flex" }}>ต้นทาง <ExternalLink size={14} aria-hidden /></a>}
                  {f.official_url && f.official_url !== i.source_url && <>{i.source_url ? " · " : ""}<a href={f.official_url} target="_blank" rel="noopener noreferrer nofollow">เว็บไซต์ทางการ</a></>}
                  {!f.official_url && <span className="sc-muted">ไม่พบลิงก์ทางการในเอกสาร ใส่ได้เลย หรือเว้นว่างแล้วเพิ่มลิงก์ฟอร์มสมัครในหน้าแก้ไข</span>}
                </span>
              </div>
              <div className="inline-form">
                <form action={approveImport} className="inline-form"><input type="hidden" name="import_id" value={i.id} />{!f.official_url && <input name="official_url" type="url" placeholder="https:// ลิงก์ทางการ (ไม่บังคับ)" aria-label="ลิงก์ทางการ" className="sc-control" style={{ minWidth: 200 }} />}<SubmitButton size="sm" icon={Check} pendingText="กำลังสร้าง">อนุมัติเป็นฉบับร่าง</SubmitButton></form>
                <form action={rejectImport}><input type="hidden" name="import_id" value={i.id} /><SubmitButton size="sm" variant="ghost" icon={X}>ไม่อนุมัติ</SubmitButton></form>
              </div>
            </article>
          );
        })}
      </Card>

      {failed.length > 0 && (
        <Card title="อ่านไม่สำเร็จ" variant="muted" subtitle="หน้าที่ AI อ่านไม่ได้หรือไม่ใช่ประกาศการแข่งขัน">
          {failed.map((i) => (
            <div key={i.id} className="list-row">
              <span className="sc-body-sm" style={{ minWidth: 0, overflowWrap: "anywhere" }}>{i.source_url ? <a href={i.source_url} target="_blank" rel="noopener noreferrer nofollow">{i.source_url}</a> : i.query} · <span className="sc-muted">{i.error}</span></span>
              <form action={rejectImport}><input type="hidden" name="import_id" value={i.id} /><SubmitButton size="sm" variant="ghost" icon={X}>ลบออก</SubmitButton></form>
            </div>
          ))}
        </Card>
      )}
      <p className="sc-body-sm sc-muted">อนุมัติแล้วจะไปที่หน้าแก้ไขของฉบับร่าง ซึ่งมีทักษะที่ AI แนะนำรอคุณอนุมัติอีกชั้นหนึ่ง ดูรายการทั้งหมดได้ที่ <Link href="/admin">หน้าผู้ดูแล</Link></p>
    </Page>
  );
}
