"use client";
import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Field, TextInput } from "@/components/ui/forms";
import { Button, IconButton } from "@/components/ui/core";
import { MAX_SCHEDULE, SCHEDULE_LABEL_IDEAS, type ScheduleItem } from "@/lib/competitions/schedule";

export type ScheduleRow = { key: number; label: string; date: string; end_date: string };
export const toRows = (items: ScheduleItem[], from = 0): ScheduleRow[] => items.map((s, i) => ({ key: from + i, label: s.label, date: s.date, end_date: s.end_date ?? "" }));
const toJson = (rows: ScheduleRow[]) => JSON.stringify(rows.map((r) => ({ label: r.label, date: r.date, end_date: r.end_date || null })));

/**
 * Dated rows with a heading the admin types (suggestions: ปิดรับสมัคร, ส่งผลงานรอบแรก,
 * ประกาศผล...). Controlled; posts the rows as JSON in one hidden field.
 */
export function ScheduleEditor({ name, rows, onChange, compact }: { name: string; rows: ScheduleRow[]; onChange: (rows: ScheduleRow[]) => void; compact?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const set = (key: number, patch: Partial<ScheduleRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => { const n = [...rows]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  const nextKey = rows.reduce((m, r) => Math.max(m, r.key), -1) + 1;
  return (
    <div className="stack-sm">
      <input type="hidden" name={name} value={toJson(rows)} />
      <datalist id={`${uid}-ideas`}>{SCHEDULE_LABEL_IDEAS.map((x) => <option key={x} value={x} />)}</datalist>
      {rows.map((r, i) => (
        <div key={r.key} className="row" style={{ gap: 6, alignItems: "flex-end", flexWrap: "wrap", padding: compact ? 0 : 8, border: compact ? undefined : "1px solid var(--color-border)", borderRadius: 8 }}>
          <label className="stack-sm sc-body-sm" style={{ gap: 4, flex: "2 1 180px" }}>หัวข้อ
            <TextInput value={r.label} maxLength={80} list={`${uid}-ideas`} placeholder="เช่น ปิดรับสมัคร หรือ ประกาศผล" aria-label={`หัวข้อกำหนดการที่ ${i + 1}`}
              onChange={(e) => set(r.key, { label: e.target.value })} /></label>
          <label className="stack-sm sc-body-sm" style={{ gap: 4, flex: "1 1 140px" }}>วันที่
            <TextInput type="date" value={r.date} onChange={(e) => set(r.key, { date: e.target.value })} /></label>
          <label className="stack-sm sc-body-sm" style={{ gap: 4, flex: "1 1 140px" }}>ถึงวันที่ (ถ้ามี)
            <TextInput type="date" value={r.end_date} onChange={(e) => set(r.key, { end_date: e.target.value })} /></label>
          <div className="row" style={{ gap: 2 }}>
            <IconButton type="button" icon={ArrowUp} label="เลื่อนรายการขึ้น" size="sm" disabled={i === 0} onClick={() => move(i, -1)} />
            <IconButton type="button" icon={ArrowDown} label="เลื่อนรายการลง" size="sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
            <IconButton type="button" icon={X} label="ลบรายการนี้" size="sm" onClick={() => onChange(rows.filter((x) => x.key !== r.key))} />
          </div>
        </div>
      ))}
      {rows.length < MAX_SCHEDULE && (
        <div className="row" style={{ gap: 8 }}>
          <Button type="button" variant="outline" size="sm" icon={Plus} onClick={() => onChange([...rows, { key: nextKey, label: "", date: "", end_date: "" }])}>
            {rows.length ? "เพิ่มกำหนดการ" : "เพิ่มวันสำคัญ"}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The competition's own schedule in the admin form. deadline / starts_on are derived from it on save. */
export function ScheduleField({ defaultValue }: { defaultValue: ScheduleItem[] }) {
  const [rows, setRows] = useState<ScheduleRow[]>(() => toRows(defaultValue.length ? defaultValue : [{ label: "ปิดรับสมัคร", date: "", end_date: null }]));
  return (
    <Field label="กำหนดการ" name="schedule" optional
      hint={`ตั้งชื่อหัวข้อเองได้ เช่น ปิดรับสมัคร ส่งผลงานรอบแรก ประกาศผล หัวข้อที่มีคำว่า "ปิดรับสมัคร" ใช้เป็นวันปิดรับสมัครของงาน และหัวข้อที่มีคำว่า "แข่ง" หรือ "เริ่ม" ใช้เป็นวันเริ่มแข่ง (ไม่เกิน ${MAX_SCHEDULE} รายการ)`}>
      <ScheduleEditor name="schedule" rows={rows} onChange={setRows} />
    </Field>
  );
}
