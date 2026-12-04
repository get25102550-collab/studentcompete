"use client";
import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Field, TextInput } from "@/components/ui/forms";
import { Button, IconButton } from "@/components/ui/core";
import { DEFAULT_LABEL, MAX_EXTRA_LINKS, linkKind, type ExtraLink } from "@/lib/competitions/extra-links";

/** Headings admins pick most often; any other text works too. */
const LABEL_IDEAS = ["สมัครแข่งขัน", "ส่งผลงาน", "กติกาและรายละเอียด", "กลุ่มติดต่อผู้จัด", "ประกาศผล", "ถาม-ตอบ"];

type Row = ExtraLink & { key: number };

/**
 * Extra links for a competition besides the official website: each row has a
 * heading ("สมัครแข่งขัน"), the link, and a short note on what it is for.
 * Posted as parallel link_label / link_url / link_note fields.
 */
export function LinksField({ defaultValue = [] }: { defaultValue?: ExtraLink[] }) {
  const uid = useId().replace(/:/g, "");
  const [seq, setSeq] = useState(defaultValue.length);
  const [rows, setRows] = useState<Row[]>(() => defaultValue.map((l, i) => ({ ...l, key: i })));

  const set = (key: number, patch: Partial<ExtraLink>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => { const n = [...rs]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const add = () => { setRows((rs) => [...rs, { key: seq, label: "", url: "", note: "" }]); setSeq((s) => s + 1); };

  return (
    <Field label="ลิงก์อื่นที่เกี่ยวข้อง" name="extra_links" optional
      hint={`เช่น Google Form สมัครหรือส่งผลงาน เพจ Facebook กลุ่ม LINE หรือไฟล์กติกา ใส่หัวข้อให้ชัดว่าลิงก์นี้ใช้ทำอะไร (ไม่เกิน ${MAX_EXTRA_LINKS} ลิงก์)`}>
      <div className="stack-sm">
        <datalist id={`${uid}-ideas`}>{LABEL_IDEAS.map((x) => <option key={x} value={x} />)}</datalist>
        {rows.map((r, i) => {
          const auto = r.url.trim() ? DEFAULT_LABEL[linkKind(r.url.trim())] : "สมัครแข่งขัน";
          return (
            <div key={r.key} className="stack-sm" style={{ padding: 12, border: "1px solid var(--color-border)", borderRadius: 8 }}>
              <div className="form-grid">
                <TextInput id={`${uid}-l${r.key}`} name="link_label" aria-label={`หัวข้อลิงก์ที่ ${i + 1}`} value={r.label} maxLength={80}
                  list={`${uid}-ideas`} placeholder={`หัวข้อ เช่น ${auto}`} onChange={(e) => set(r.key, { label: e.target.value })} />
                <TextInput id={`${uid}-u${r.key}`} name="link_url" type="url" inputMode="url" aria-label={`ลิงก์ที่ ${i + 1}`} value={r.url} maxLength={1000}
                  placeholder="https://forms.gle/…" onChange={(e) => set(r.key, { url: e.target.value })} />
              </div>
              <TextInput id={`${uid}-n${r.key}`} name="link_note" aria-label={`คำอธิบายลิงก์ที่ ${i + 1}`} value={r.note} maxLength={200}
                placeholder="ใช้ทำอะไร เช่น กรอกภายใน 20 ธ.ค. ทีมละ 1 ฟอร์ม (ไม่บังคับ)" onChange={(e) => set(r.key, { note: e.target.value })} />
              <div className="row" style={{ justifyContent: "flex-end", gap: 4 }}>
                <IconButton type="button" icon={ArrowUp} label="เลื่อนลิงก์ขึ้น" size="sm" disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton type="button" icon={ArrowDown} label="เลื่อนลิงก์ลง" size="sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
                <Button type="button" variant="ghost" size="sm" icon={X} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>ลบลิงก์นี้</Button>
              </div>
            </div>
          );
        })}
        {rows.length < MAX_EXTRA_LINKS && (
          <div><Button type="button" variant="outline" size="sm" icon={Plus} onClick={add}>{rows.length ? "เพิ่มลิงก์อีก" : "เพิ่มลิงก์"}</Button></div>
        )}
      </div>
    </Field>
  );
}
