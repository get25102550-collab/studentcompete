import { ActionForm, Field, FormMessage, Select, SubmitButton, Switch, TextInput, Textarea } from "@/components/ui/forms";
import type { ActionState } from "@/lib/action";

export function TeamForm({ action, competitions, team, submitLabel }: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  competitions: { id: string; title: string }[];
  team?: { id: string; name: string; description: string | null; requirements?: string | null; competition_id: string | null; capacity: number; is_recruiting: boolean };
  submitLabel: string;
}) {
  return (
    <ActionForm action={action} className="stack">
      {team?.id && <input type="hidden" name="team_id" value={team.id} />}
      <Field label="ชื่อทีม" name="name" required><TextInput name="name" defaultValue={team?.name} maxLength={80} required /></Field>
      <Field label="คำอธิบายทีม" name="description" optional hint="เป้าหมาย สิ่งที่ทีมกำลังทำ และคนแบบไหนที่อยากชวน (ทุกคนที่เข้าสู่ระบบมองเห็น)">
        <Textarea name="description" defaultValue={team?.description ?? ""} maxLength={1000} rows={4} />
      </Field>
      <Field label="คุณสมบัติสมาชิกที่ต้องการ" name="requirements" optional
        hint="เช่น ชั้นปี ทักษะ เวลาที่ว่าง หรือประสบการณ์ ถ้าเลือกการแข่งขัน ระบบจะส่งคุณสมบัตินี้ไปพร้อมอีเมลแจ้งนักเรียนที่บันทึกงานนั้นไว้">
        <Textarea name="requirements" defaultValue={team?.requirements ?? ""} maxLength={1000} rows={3} />
      </Field>
      <Field label="การแข่งขัน" name="competition_id" optional>
        <Select name="competition_id" defaultValue={team?.competition_id ?? ""} placeholder="ยังไม่ระบุ" options={competitions.map((c) => ({ value: c.id, label: c.title }))} />
      </Field>
      <Field label="จำนวนสมาชิกสูงสุด" name="capacity" required hint="2–12 คน รวมหัวหน้าทีม">
        <TextInput name="capacity" type="number" min={2} max={12} defaultValue={team?.capacity ?? 4} required style={{ maxWidth: 120 }} />
      </Field>
      <Switch name="is_recruiting" label="เปิดรับสมาชิก" description="ทีมจะแสดงในหน้าค้นหาทีม และนักเรียนคนอื่นส่งคำขอเข้าร่วมได้" defaultChecked={team?.is_recruiting ?? true} />
      <FormMessage />
      <div><SubmitButton pendingText="กำลังบันทึก">{submitLabel}</SubmitButton></div>
    </ActionForm>
  );
}
