/**
 * Application fees on a competition ("ค่าใช้จ่ายในการสมัคร"), as a list of items
 * the admin writes: a heading ("ค่าสมัครต่อทีม"), an amount in baht and a short
 * note ("ภายใน 15 ม.ค."). Stored in competitions.fee_items as a JSON array of
 * { label, amount, note } in the admin's order. amount 0 means free; null means
 * the item has no single price (the note says what it is, e.g. "ตามจริง").
 */
import { z } from "zod";

export const MAX_FEE_ITEMS = 10;
export const MAX_FEE_AMOUNT = 1_000_000;

export type FeeItem = { label: string; amount: number | null; note: string };

/** Headings admins pick most often; any other text works too. */
export const FEE_LABEL_IDEAS = ["ค่าสมัครต่อคน", "ค่าสมัครต่อทีม", "ค่าสมัคร Early Bird", "ค่าสมัครปกติ", "ค่าที่พัก", "ค่าอาหาร", "ค่าเดินทาง", "ค่ามัดจำ", "ไม่มีค่าสมัคร"];

export const feeItemsSchema = z
  .array(z.object({
    label: z.string().trim().min(1, "ใส่หัวข้อค่าใช้จ่ายทุกรายการ").max(80, "หัวข้อค่าใช้จ่ายยาวได้ไม่เกิน 80 ตัวอักษร"),
    amount: z.number({ error: "ใส่จำนวนเงินเป็นตัวเลข (บาท) หรือเว้นว่าง" }).int("ใส่จำนวนเงินเป็นจำนวนเต็ม (บาท)").min(0, "จำนวนเงินต้องไม่ติดลบ").max(MAX_FEE_AMOUNT, "จำนวนเงินมากเกินไป").nullable(),
    note: z.string().trim().max(200, "คำอธิบายยาวได้ไม่เกิน 200 ตัวอักษร"),
  }))
  .max(MAX_FEE_ITEMS, `เพิ่มค่าใช้จ่ายได้ไม่เกิน ${MAX_FEE_ITEMS} รายการ`);

/** "1,500" / "1500 บาท" / "ฟรี" → number; "" → null; anything else → NaN (rejected by the schema). */
export function parseFeeAmount(raw: string): number | null {
  const s = raw.trim().replace(/[,\s]/g, "").replace(/บาท$|฿$|^฿/g, "");
  if (!s) return null;
  if (/^(ฟรี|free)$/i.test(s)) return 0;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN;
}

/** Rows from the admin form: fee_label[i], fee_amount[i] and fee_note[i] go together; fully empty rows are dropped. */
export function feeItemsFromForm(fd: FormData): FeeItem[] {
  const labels = fd.getAll("fee_label").map(String);
  const amounts = fd.getAll("fee_amount").map(String);
  const notes = fd.getAll("fee_note").map(String);
  const out: FeeItem[] = [];
  labels.forEach((raw, i) => {
    const label = raw.trim();
    const amountRaw = (amounts[i] ?? "").trim();
    const note = (notes[i] ?? "").trim();
    if (!label && !amountRaw && !note) return;
    out.push({ label, amount: parseFeeAmount(amountRaw), note });
  });
  return out;
}

/** Whatever is in the column, keep only well-formed items. */
export function cleanFeeItems(value: unknown): FeeItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({
      label: typeof x.label === "string" ? x.label.trim() : "",
      amount: typeof x.amount === "number" && Number.isFinite(x.amount) && x.amount >= 0 ? Math.round(x.amount) : null,
      note: typeof x.note === "string" ? x.note.trim() : "",
    }))
    .filter((x) => x.label)
    .slice(0, MAX_FEE_ITEMS);
}

/** How an amount reads on the page: "ฟรี", "1,500 บาท", or null when there is no single price. */
export function feeAmountText(amount: number | null): string | null {
  if (amount === null) return null;
  return amount === 0 ? "ฟรี" : `${amount.toLocaleString("en-US")} บาท`;
}

/** True when every item with a price is free (and there is at least one). */
export function allFree(items: FeeItem[]) {
  const priced = items.filter((i) => i.amount !== null);
  return priced.length > 0 && priced.every((i) => i.amount === 0);
}
