import type { Tables } from "@/lib/database.types";
import { CAMP_CATEGORIES } from "@/lib/options";
import { ActionForm, Checkbox, Field, FormMessage, Select, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { PosterField } from "@/components/admin/poster-field";
import { saveCamp } from "./actions";

export function CampForm({ c }: { c?: Tables<"camps"> }) {
  const years = Array.from({ length: 8 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
  const cats = [...CAMP_CATEGORIES, ...(c?.category && !CAMP_CATEGORIES.includes(c.category) ? [c.category] : [])];
  return (
    <ActionForm action={saveCamp} className="stack">
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="ชื่อค่าย" name="title" required><TextInput name="title" defaultValue={c?.title} maxLength={200} /></Field>
      <div className="form-grid">
        <Field label="ผู้จัด" name="organizer" required><TextInput name="organizer" defaultValue={c?.organizer} maxLength={200} /></Field>
        <Field label="หมวด" name="category" required><Select name="category" defaultValue={c?.category ?? ""} placeholder="เลือกหมวด" options={cats.map((x) => ({ value: x, label: x }))} /></Field>
      </div>
      <Field label="รายละเอียด" name="description" optional><Textarea name="description" defaultValue={c?.description ?? ""} rows={5} maxLength={4000} /></Field>
      {/* Optional English versions (migration 20261204000030), shown to visitors who choose English. */}
      <Field label="ชื่อ (ภาษาอังกฤษ)" name="title_en" optional hint="แสดงเมื่อผู้ใช้เลือก English ถ้าเว้นว่างจะแสดงชื่อภาษาไทย"><TextInput name="title_en" defaultValue={(c as { title_en?: string | null } | undefined)?.title_en ?? ""} maxLength={200} lang="en" /></Field>
      <Field label="รายละเอียด (ภาษาอังกฤษ)" name="description_en" optional hint="ถ้าเว้นว่าง หน้าภาษาอังกฤษจะแสดงรายละเอียดภาษาไทยพร้อมหมายเหตุ"><Textarea name="description_en" defaultValue={(c as { description_en?: string | null } | undefined)?.description_en ?? ""} rows={5} maxLength={4000} lang="en" /></Field>
      <div className="form-grid">
        <Field label="ปิดรับสมัคร" name="deadline" optional><TextInput name="deadline" type="date" defaultValue={c?.deadline ?? ""} /></Field>
        <Field label="วันเริ่มค่าย" name="starts_on" optional><TextInput name="starts_on" type="date" defaultValue={c?.starts_on ?? ""} /></Field>
        <Field label="วันสิ้นสุดค่าย" name="ends_on" optional><TextInput name="ends_on" type="date" defaultValue={c?.ends_on ?? ""} /></Field>
      </div>
      <Field label="ระดับการศึกษาที่สมัครได้" name="eligibility_levels" required>
        <div className="inline-form">
          <Checkbox name="eligibility_levels" value="high_school" label="มัธยม" defaultChecked={c ? c.eligibility_levels.includes("high_school") : true} />
          <Checkbox name="eligibility_levels" value="university" label="มหาวิทยาลัย" defaultChecked={c ? c.eligibility_levels.includes("university") : false} />
        </div>
      </Field>
      <div className="form-grid">
        <Field label="ชั้นปีต่ำสุด" name="min_year" optional><Select name="min_year" defaultValue={c?.min_year ?? ""} placeholder="ไม่จำกัด" options={years} /></Field>
        <Field label="ชั้นปีสูงสุด" name="max_year" optional><Select name="max_year" defaultValue={c?.max_year ?? ""} placeholder="ไม่จำกัด" options={years} /></Field>
      </div>
      <Field label="หมายเหตุคุณสมบัติ" name="eligibility_note" optional><TextInput name="eligibility_note" defaultValue={c?.eligibility_note ?? ""} maxLength={500} placeholder="เช่น เกรดเฉลี่ยวิทย์-คณิต 3.00 ขึ้นไป" /></Field>
      <div className="form-grid">
        <Field label="ค่าใช้จ่าย (บาท)" name="fee" optional hint="ใส่ 0 ถ้าฟรี เว้นว่างถ้าผู้จัดไม่ระบุ"><TextInput name="fee" type="number" min={0} max={1000000} defaultValue={c?.fee ?? ""} /></Field>
        <Field label="จำนวนที่รับ (คน)" name="seats" optional><TextInput name="seats" type="number" min={1} max={100000} defaultValue={c?.seats ?? ""} /></Field>
      </div>
      <div className="form-grid">
        <Field label="การจัด" name="location_type" required><Select name="location_type" defaultValue={c?.location_type ?? "onsite"} options={[{ value: "onsite", label: "ออนไซต์" }, { value: "online", label: "ออนไลน์" }, { value: "hybrid", label: "ไฮบริด" }]} /></Field>
        <Field label="สถานที่" name="location" optional><TextInput name="location" defaultValue={c?.location ?? ""} maxLength={200} placeholder="เช่น มหาวิทยาลัยขอนแก่น จ.ขอนแก่น" /></Field>
      </div>
      <Field label="เว็บไซต์ทางการ / หน้ารับสมัคร" name="official_url" required hint="ต้องเป็นแหล่งข้อมูลจริงของผู้จัด"><TextInput name="official_url" type="url" defaultValue={c?.official_url ?? ""} placeholder="https://" /></Field>
      <PosterField defaultValue={c?.poster_url} />
      <div className="form-grid">
        <Field label="ตรวจสอบกับแหล่งทางการเมื่อ" name="source_checked_at" optional hint="จำเป็นก่อนเผยแพร่"><TextInput name="source_checked_at" type="date" defaultValue={c?.source_checked_at ?? ""} /></Field>
      </div>
      <Checkbox name="is_published" label="เผยแพร่ให้นักเรียนเห็น" defaultChecked={c?.is_published ?? false} />
      <FormMessage />
      <div><SubmitButton pendingText="กำลังบันทึก">{c ? "บันทึก" : "สร้างค่าย"}</SubmitButton></div>
    </ActionForm>
  );
}
