"use client";
import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Field, TextInput } from "@/components/ui/forms";
import { Button, IconButton } from "@/components/ui/core";
import { MAX_TRACKS, type TrackItem } from "@/lib/competitions/tracks";
import { ScheduleEditor, toRows, type ScheduleRow } from "./schedule-editor";

type Row = { key: number; name: string; schedule: ScheduleRow[]; note: string };

/**
 * Competition categories/topics, each with its own schedule (headings the admin
 * writes) and a short note. Posted as parallel track_name / track_schedule (JSON) /
 * track_note fields.
 */
export function TracksField({ defaultValue = [] }: { defaultValue?: TrackItem[] }) {
  const uid = useId().replace(/:/g, "");
  const [seq, setSeq] = useState(defaultValue.length);
  const [rows, setRows] = useState<Row[]>(() => defaultValue.map((t, i) => ({ key: i, name: t.name, schedule: toRows(t.schedule), note: t.note })));
  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => { const n = [...rs]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const add = () => { setRows((rs) => [...rs, { key: seq, name: "", schedule: toRows([{ label: "ปิดรับสมัคร", date: "", end_date: null }]), note: "" }]); setSeq((s) => s + 1); };

  return (
    <Field label="ประเภทหรือหัวข้อการแข่งขันและกำหนดการ" name="tracks" optional
      hint={`ใช้เมื่องานนี้มีการแข่งหลายประเภท หลายหัวข้อ หรือหลายรุ่น และแต่ละแบบมีกำหนดการต่างกัน ถ้าเว้นว่าง AI จะลองกรอกให้จากโปสเตอร์และลิงก์ตอนตรวจข้อมูล (ไม่เกิน ${MAX_TRACKS} รายการ)`}>
      <div className="stack-sm">
        {rows.map((r, i) => (
          <div key={r.key} className="stack-sm" style={{ padding: 12, border: "1px solid var(--color-border)", borderRadius: 8 }}>
            <TextInput id={`${uid}-n${r.key}`} name="track_name" aria-label={`ชื่อประเภทการแข่งขันที่ ${i + 1}`} value={r.name} maxLength={120}
              placeholder="ชื่อประเภทหรือหัวข้อ เช่น ระดับมัธยมปลาย ประเภททีม หรือหัวข้อ Smart City" onChange={(e) => set(r.key, { name: e.target.value })} />
            <ScheduleEditor name="track_schedule" compact rows={r.schedule} onChange={(schedule) => set(r.key, { schedule })} />
            <TextInput id={`${uid}-d${r.key}`} name="track_note" aria-label={`รายละเอียดประเภทการแข่งขันที่ ${i + 1}`} value={r.note} maxLength={300}
              placeholder="รายละเอียด เช่น ม.4–ม.6 ทีมละ 3 คน รอบชิงที่กรุงเทพฯ (ไม่บังคับ)" onChange={(e) => set(r.key, { note: e.target.value })} />
            <div className="row" style={{ justifyContent: "flex-end", gap: 4 }}>
              <IconButton type="button" icon={ArrowUp} label="เลื่อนประเภทขึ้น" size="sm" disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton type="button" icon={ArrowDown} label="เลื่อนประเภทลง" size="sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
              <Button type="button" variant="ghost" size="sm" icon={X} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>ลบประเภทนี้</Button>
            </div>
          </div>
        ))}
        {rows.length < MAX_TRACKS && (
          <div className="row" style={{ gap: 8 }}>
            <Button type="button" variant="outline" size="sm" icon={Plus} onClick={add}>{rows.length ? "เพิ่มประเภทอีก" : "เพิ่มประเภทการแข่งขัน"}</Button>
          </div>
        )}
      </div>
    </Field>
  );
}
