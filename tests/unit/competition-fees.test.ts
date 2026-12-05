import { describe, expect, it } from "vitest";
import { allFree, cleanFeeItems, feeAmountText, feeItemsFromForm, feeItemsSchema, parseFeeAmount } from "@/lib/competitions/fees";
import { toEnglish } from "@/lib/i18n/translate";

function form(rows: [string, string, string][]) {
  const fd = new FormData();
  for (const [label, amount, note] of rows) { fd.append("fee_label", label); fd.append("fee_amount", amount); fd.append("fee_note", note); }
  return fd;
}

describe("competition application fees", () => {
  it("parses amounts the way admins type them", () => {
    expect(parseFeeAmount("1,500")).toBe(1500);
    expect(parseFeeAmount(" 300 บาท ")).toBe(300);
    expect(parseFeeAmount("฿200")).toBe(200);
    expect(parseFeeAmount("ฟรี")).toBe(0);
    expect(parseFeeAmount("")).toBeNull();
    expect(parseFeeAmount("แล้วแต่")).toBeNaN();
  });

  it("reads rows from the form and drops fully empty ones", () => {
    const items = feeItemsFromForm(form([
      ["ค่าสมัครต่อทีม", "500", "ภายใน 15 ม.ค."],
      ["", "", ""],
      ["ค่าที่พัก", "", "ตามจริง"],
    ]));
    expect(items).toEqual([
      { label: "ค่าสมัครต่อทีม", amount: 500, note: "ภายใน 15 ม.ค." },
      { label: "ค่าที่พัก", amount: null, note: "ตามจริง" },
    ]);
    expect(feeItemsSchema.safeParse(items).success).toBe(true);
  });

  it("rejects a row without a heading, a non-number amount, and too many rows", () => {
    expect(feeItemsSchema.safeParse(feeItemsFromForm(form([["", "500", ""]]))).success).toBe(false);
    const bad = feeItemsSchema.safeParse(feeItemsFromForm(form([["ค่าสมัคร", "แล้วแต่", ""]])));
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0]?.message).toBe("ใส่จำนวนเงินเป็นตัวเลข (บาท) หรือเว้นว่าง");
    expect(feeItemsSchema.safeParse(Array.from({ length: 11 }, () => ({ label: "x", amount: 1, note: "" }))).success).toBe(false);
  });

  it("cleans whatever is in the column", () => {
    expect(cleanFeeItems(null)).toEqual([]);
    expect(cleanFeeItems([{ label: "ค่าสมัคร", amount: 100 }, { amount: 5 }, "x", { label: "ฟรี", amount: -1, note: "n" }]))
      .toEqual([{ label: "ค่าสมัคร", amount: 100, note: "" }, { label: "ฟรี", amount: null, note: "n" }]);
  });

  it("formats amounts and detects free competitions", () => {
    expect(feeAmountText(0)).toBe("ฟรี");
    expect(feeAmountText(1500)).toBe("1,500 บาท");
    expect(feeAmountText(null)).toBeNull();
    expect(allFree([{ label: "a", amount: 0, note: "" }, { label: "b", amount: null, note: "" }])).toBe(true);
    expect(allFree([{ label: "a", amount: 0, note: "" }, { label: "b", amount: 10, note: "" }])).toBe(false);
  });

  it("has English for the page and form text", () => {
    expect(toEnglish("ค่าใช้จ่ายในการสมัคร")).toBe("Application fees");
    expect(toEnglish("1,500 บาท")).toBe("1,500 baht");
    expect(toEnglish("ฟรี")).toBe("Free");
    expect(toEnglish("ค่าสมัครต่อทีม")).toBe("Fee per team");
    expect(toEnglish("หัวข้อค่าใช้จ่ายที่ 2")).toBe("Fee 2 heading");
    expect(toEnglish("แยกเป็นรายการย่อยได้ เช่น ค่าสมัครต่อคน ค่าสมัครต่อทีม ราคา Early Bird ใส่ 0 ถ้าฟรี เว้นจำนวนเงินว่างถ้าไม่มีราคาตายตัว (ไม่เกิน 10 รายการ)")).toMatch(/^Split into items/);
    expect(toEnglish("บันทึกแล้ว (ยังบันทึกค่าใช้จ่ายในการสมัครไม่ได้ ต้องรัน migration ค่าใช้จ่ายในฐานข้อมูลก่อน)")).toMatch(/^Saved/);
  });
});
