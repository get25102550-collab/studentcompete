"use client";
import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Field, TextInput } from "@/components/ui/forms";
import { Button, IconButton } from "@/components/ui/core";
import { FEE_LABEL_IDEAS, MAX_FEE_ITEMS, type FeeItem } from "@/lib/competitions/fees";

type Row = { key: number; label: string; amount: string; note: string };

/**
 * Application fees for a competition, as sub-items: each row has a heading
 * ("ค่าสมัครต่อทีม"), an amount in baht (0 = free, blank = no single price) and
 * an optional note. Posted as parallel fee_label / fee_amount / fee_note fields.
 */
export function FeesField({ defaultValue = [] }: { defaultValue?: FeeItem[] }) {
  const uid = useId().replace(/:/g, "");
  const [seq, setSeq] = useState(defaultValue.length);
  const [rows, setRows] = useState<Row[]>(() => defaultValue.map((f, i) => ({ key: i, label: f.label, amount: f.amount === null ? "" : String(f.amount), note: f.note })));

  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => { const n = [...rs]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const add = (preset?: Partial<Row>) => { setRows((rs) => [...rs, { key: seq, label: "", amount: "", note: "", ...preset }]); setSeq((s) => s + 1); };

  return (
    <Field label="ค่าใช้จ่ายในการสมัคร" name="fee_items" optional
      hint={`แยกเป็นรายการย่อยได้ เช่น ค่าสมัครต่อคน ค่าสมัครต่อทีม ราคา Early Bird ใส่ 0 ถ้าฟรี เว้นจำนวนเงินว่างถ้าไม่มีราคาตายตัว (ไม่เกิน ${MAX_FEE_ITEMS} รายการ)`}>
      <div className="stack-sm">
        <datalist id={`${uid}-ideas`}>{FEE_LABEL_IDEAS.map((x) => <option key={x} value={x} />)}</datalist>
        {rows.map((r, i) => (
          <div key={r.key} className="stack-sm" style={{ padding: 12, border: "1px solid var(--color-border)", borderRadius: 8 }}>
            <div className="form-grid">
              <TextInput id={`${uid}-l${r.key}`} name="fee_label" aria-label={`หัวข้อค่าใช้จ่ายที่ ${i + 1}`} value={r.label} maxLength={80}
                list={`${uid}-ideas`} placeholder="หัวข้อ เช่น ค่าสมัครต่อทีม" onChange={(e) => set(r.key, { label: e.target.value })} />
              <TextInput id={`${uid}-a${r.key}`} name="fee_amount" inputMode="numeric" aria-label={`จำนวนเงินรายการที่ ${i + 1} (บาท)`} value={r.amount} maxLength={12}
                placeholder="จำนวนเงิน (บาท) เช่น 500 หรือ 0 ถ้าฟรี" onChange={(e) => set(r.key, { amount: e.target.value })} />
            </div>
            <TextInput id={`${uid}-n${r.key}`} name="fee_note" aria-label={`รายละเอียดค่าใช้จ่ายที่ ${i + 1}`} value={r.note} maxLength={200}
              placeholder="รายละเอียด เช่น ชำระภายใน 15 ม.ค. รวมค่าอาหารแล้ว (ไม่บังคับ)" onChange={(e) => set(r.key, { note: e.target.value })} />
            <div className="row" style={{ justifyContent: "flex-end", gap: 4 }}>
              <IconButton type="button" icon={ArrowUp} label="เลื่อนรายการขึ้น" size="sm" disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton type="button" icon={ArrowDown} label="เลื่อนรายการลง" size="sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
              <Button type="button" variant="ghost" size="sm" icon={X} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>ลบรายการนี้</Button>
            </div>
          </div>
        ))}
        {rows.length < MAX_FEE_ITEMS && (
          <div className="row" style={{ gap: 8 }}>
            <Button type="button" variant="outline" size="sm" icon={Plus} onClick={() => add()}>{rows.length ? "เพิ่มรายการอีก" : "เพิ่มค่าใช้จ่าย"}</Button>
            {!rows.length && <Button type="button" variant="ghost" size="sm" onClick={() => add({ label: "ไม่มีค่าสมัคร", amount: "0" })}>สมัครฟรี</Button>}
          </div>
        )}
      </div>
    </Field>
  );
}
