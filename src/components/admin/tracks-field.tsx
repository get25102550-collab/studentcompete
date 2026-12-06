"use client";
import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Field, TextInput } from "@/components/ui/forms";
import { Button, IconButton } from "@/components/ui/core";
import { MAX_TRACKS, type TrackItem } from "@/lib/competitions/tracks";

type Row = { key: number; name: string; deadline: string; starts_on: string; ends_on: string; note: string };

/**
 * Competition categories/tracks, each with its own dates: name ("ระดับมัธยมปลาย"),
 * closing date, event start and end, and a short note. Posted as parallel
 * track_name / track_deadline / track_starts_on / track_ends_on / track_note fields.
 */
export function TracksField({ defaultValue = [] }: { defaultValue?: TrackItem[] }) {
  const uid = useId().replace(/:/g, "");
  const [seq, setSeq] = useState(defaultValue.length);
  const [rows, setRows] = useState<Row[]>(() => defaultValue.map((t, i) => ({
    key: i, name: t.name, deadline: t.deadline ?? "", starts_on: t.starts_on ?? "", ends_on: t.ends_on ?? "", note: t.note,
  })));
  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => { const n = [...rs]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const add = () => { setRows((rs) => [...rs, { key: seq, name: "", deadline: "", starts_on: "", ends_on: "", note: "" }]); setSeq((s) => s + 1); };

  return (
    <Field label="ประเภทหรือหัวข้อการแข่งขันและกำหนดการ" name="tracks" optional
      hint={`ใช้เมื่องานนี้มีการแข่งหลายประเภท หลายหัวข้อ หรือหลายรุ่น และแต่ละแบบมีวันปิดรับสมัครหรือวันแข่งต่างกัน ถ้าเว้นว่าง AI จะลองกรอกให้จากโปสเตอร์และลิงก์ตอนตรวจข้อมูล (ไม่เกิน ${MAX_TRACKS} รายการ)`}>
      <div className="stack-sm">
        {rows.map((r, i) => (
          <div key={r.key} className="stack-sm" style={{ padding: 12, border: "1px solid var(--color-border)", borderRadius: 8 }}>
            <TextInput id={`${uid}-n${r.key}`} name="track_name" aria-label={`ชื่อประเภทการแข่งขันที่ ${i + 1}`} value={r.name} maxLength={120}
              placeholder="ชื่อประเภทหรือหัวข้อ เช่น ระดับมัธยมปลาย ประเภททีม หรือหัวข้อ Smart City" onChange={(e) => set(r.key, { name: e.target.value })} />
            <div className="form-grid">
              <label className="stack-sm sc-body-sm" style={{ gap: 4 }}>ปิดรับสมัคร
                <TextInput name="track_deadline" type="date" value={r.deadline} onChange={(e) => set(r.key, { deadline: e.target.value })} /></label>
              <label className="stack-sm sc-body-sm" style={{ gap: 4 }}>วันแข่ง (วันแรก)
                <TextInput name="track_starts_on" type="date" value={r.starts_on} onChange={(e) => set(r.key, { starts_on: e.target.value })} /></label>
              <label className="stack-sm sc-body-sm" style={{ gap: 4 }}>ถึงวันที่ (ถ้ามี)
                <TextInput name="track_ends_on" type="date" value={r.ends_on} onChange={(e) => set(r.key, { ends_on: e.target.value })} /></label>
            </div>
            <TextInput id={`${uid}-d${r.key}`} name="track_note" aria-label={`รายละเอียดประเภทการแข่งขันที่ ${i + 1}`} value={r.note} maxLength={300}
              placeholder="รายละเอียด เช่น ม.4–ม.6 ทีมละ 3 คน รอบชิงที่กรุงเทพฯ (ไม่บังคับ)" onChange={(e) => set(r.key, { note: e.target.value })} />
            <div className="row" style={{ justifyContent: "flex-end", gap: 4 }}>
              <IconButton type="button" icon={ArrowUp} label="เลื่อนรายการขึ้น" size="sm" disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton type="button" icon={ArrowDown} label="เลื่อนรายการลง" size="sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
              <Button type="button" variant="ghost" size="sm" icon={X} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>ลบรายการนี้</Button>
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
