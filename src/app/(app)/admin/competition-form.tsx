import { LinksField } from "@/components/admin/links-field";
import { FeesField } from "@/components/admin/fees-field";
import { cleanFeeItems } from "@/lib/competitions/fees";
import { TracksField } from "@/components/admin/tracks-field";
import { ScheduleField } from "@/components/admin/schedule-editor";
import { scheduleOrLegacy } from "@/lib/competitions/schedule";
import { cleanTracks } from "@/lib/competitions/tracks";
import { cleanExtraLinks } from "@/lib/competitions/extra-links";
import { LEVELS } from "@/lib/domain/levels";
import type { Tables } from "@/lib/database.types";
import type { Domain } from "@/lib/data/skills";
import { ActionForm, Checkbox, Field, FormMessage, Select, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { PosterField } from "@/components/admin/poster-field";
import { GalleryField } from "@/components/admin/gallery-field";
import { saveCompetition } from "./actions";

export function CompetitionForm({ c, reqs = [], catalog, categories }: { c?: Tables<"competitions">; reqs?: { skill_id: number; required_level: number }[]; catalog: Domain[]; categories: string[] }) {
  const req = new Map(reqs.map((r) => [r.skill_id, r.required_level]));
  const lvl = [{ value: "0", label: "ไม่กำหนด" }, ...LEVELS.map((l) => ({ value: String(l.level), label: `${l.level} · ${l.th}` }))];
  const years = Array.from({ length: 8 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
  return (
    <ActionForm action={saveCompetition} className="stack">
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="ชื่อการแข่งขัน" name="title" required><TextInput name="title" defaultValue={c?.title} maxLength={200} /></Field>
      <div className="form-grid">
        <Field label="ผู้จัด" name="organizer" required><TextInput name="organizer" defaultValue={c?.organizer} maxLength={200} /></Field>
        <Field label="หมวด" name="category" required><Select name="category" defaultValue={c?.category ?? ""} placeholder="เลือกหมวด" options={[...categories, ...(c?.category && !categories.includes(c.category) ? [c.category] : [])].map((x) => ({ value: x, label: x }))} /></Field>
      </div>
      <Field label="รายละเอียด" name="description" optional><Textarea name="description" defaultValue={c?.description ?? ""} rows={5} maxLength={4000} /></Field>
      {/* Optional English versions (migration 20261204000030), shown to visitors who choose English. */}
      <Field label="ชื่อ (ภาษาอังกฤษ)" name="title_en" optional hint="แสดงเมื่อผู้ใช้เลือก English ถ้าเว้นว่างจะแสดงชื่อภาษาไทย"><TextInput name="title_en" defaultValue={(c as { title_en?: string | null } | undefined)?.title_en ?? ""} maxLength={200} lang="en" /></Field>
      <Field label="รายละเอียด (ภาษาอังกฤษ)" name="description_en" optional hint="ถ้าเว้นว่าง หน้าภาษาอังกฤษจะแสดงรายละเอียดภาษาไทยพร้อมหมายเหตุ"><Textarea name="description_en" defaultValue={(c as { description_en?: string | null } | undefined)?.description_en ?? ""} rows={5} maxLength={4000} lang="en" /></Field>
      {/* Dated items with admin-written headings; deadline / starts_on are derived from them on save (migration 20261207000040). */}
      <ScheduleField defaultValue={scheduleOrLegacy((c as { schedule?: unknown } | undefined)?.schedule, c?.deadline, c?.starts_on)} />
      <Field label="ระดับการศึกษาที่สมัครได้" name="eligibility_levels" required>
        <div className="inline-form">
          <Checkbox name="eligibility_levels" value="high_school" label="มัธยม" defaultChecked={c ? c.eligibility_levels.includes("high_school") : true} />
          <Checkbox name="eligibility_levels" value="university" label="มหาวิทยาลัย" defaultChecked={c ? c.eligibility_levels.includes("university") : true} />
        </div>
      </Field>
      <div className="form-grid">
        <Field label="ชั้นปีต่ำสุด" name="min_year" optional><Select name="min_year" defaultValue={c?.min_year ?? ""} placeholder="ไม่จำกัด" options={years} /></Field>
        <Field label="ชั้นปีสูงสุด" name="max_year" optional><Select name="max_year" defaultValue={c?.max_year ?? ""} placeholder="ไม่จำกัด" options={years} /></Field>
      </div>
      <Field label="หมายเหตุคุณสมบัติ" name="eligibility_note" optional><TextInput name="eligibility_note" defaultValue={c?.eligibility_note ?? ""} maxLength={500} /></Field>
      <div className="form-grid">
        <Field label="รูปแบบ" name="format" required><Select name="format" defaultValue={c?.format ?? "either"} options={[{ value: "individual", label: "เดี่ยว" }, { value: "team", label: "ทีม" }, { value: "either", label: "เดี่ยวหรือทีม" }]} /></Field>
        <Field label="ขนาดทีมต่ำสุด" name="team_size_min" optional><TextInput name="team_size_min" type="number" min={1} max={20} defaultValue={c?.team_size_min ?? ""} /></Field>
        <Field label="ขนาดทีมสูงสุด" name="team_size_max" optional><TextInput name="team_size_max" type="number" min={1} max={20} defaultValue={c?.team_size_max ?? ""} /></Field>
      </div>
      {/* select("*") on the edit page brings tracks once migration 20261207000039 has run. */}
      <TracksField defaultValue={cleanTracks((c as { tracks?: unknown } | undefined)?.tracks)} />
      {/* select("*") on the edit page brings fee_items once migration 20261205000034 has run. */}
      <FeesField defaultValue={cleanFeeItems((c as { fee_items?: unknown } | undefined)?.fee_items)} />
      <div className="form-grid">
        <Field label="การจัด" name="location_type" required><Select name="location_type" defaultValue={c?.location_type ?? "online"} options={[{ value: "online", label: "ออนไลน์" }, { value: "onsite", label: "ออนไซต์" }, { value: "hybrid", label: "ไฮบริด" }]} /></Field>
        <Field label="สถานที่" name="location" optional><TextInput name="location" defaultValue={c?.location ?? ""} maxLength={200} /></Field>
      </div>
      <Field label="เว็บไซต์ทางการ" name="official_url" optional hint="แหล่งข้อมูลจริงของผู้จัด ถ้างานนี้มีแค่ฟอร์มสมัคร เว้นว่างไว้แล้วใส่ลิงก์ฟอร์มในช่องลิงก์อื่นด้านล่าง"><TextInput name="official_url" type="url" defaultValue={c?.official_url ?? ""} placeholder="https://" /></Field>
      {/* select("*") on the edit page brings extra_links once the migration has run. */}
      <LinksField defaultValue={cleanExtraLinks((c as { extra_links?: unknown } | undefined)?.extra_links)} />
      <PosterField defaultValue={c?.poster_url} />
      <GalleryField defaultValue={c?.gallery_urls} />
      <fieldset className="skill-fieldset stack-sm">
        <legend className="sc-field__label">ทักษะที่แนะนำ (ใช้คำนวณความพร้อม)</legend>
        <div className="grid-2">
          {catalog.flatMap((d) => d.skills).map((s) => (
            <label key={s.id} className="inline-form sc-body-sm" style={{ justifyContent: "space-between" }}>
              <span>{s.name_th}</span>
              <select className="mini-select" name={`req_${s.id}`} defaultValue={String(req.get(s.id) ?? 0)}>{lvl.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-grid">
        <Field label="ตรวจสอบกับแหล่งทางการเมื่อ" name="source_checked_at" optional hint="จำเป็นก่อนเผยแพร่"><TextInput name="source_checked_at" type="date" defaultValue={c?.source_checked_at ?? ""} /></Field>
      </div>
      <Checkbox name="is_published" label="เผยแพร่ให้นักเรียนเห็น" defaultChecked={c?.is_published ?? false} />
      <FormMessage />
      <div><SubmitButton pendingText="กำลังบันทึก">{c ? "บันทึก" : "สร้างการแข่งขัน"}</SubmitButton></div>
    </ActionForm>
  );
}
