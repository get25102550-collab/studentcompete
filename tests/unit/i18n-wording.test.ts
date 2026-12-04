import { describe, expect, it } from "vitest";
import { EN_EXACT, EN_PATTERNS } from "@/lib/i18n/en";
import { toEnglish } from "@/lib/i18n/translate";

const english = [...Object.values(EN_EXACT), ...EN_PATTERNS.map(([, en]) => en)];

describe("English dictionary wording", () => {
  it("uses US spelling throughout", () => {
    const british = english.filter((s) => /\b(analys(e|ed|ing)|organis(e|ed|ing|er)|summaris(e|ed)|labelled|colour|centre)\b/i.test(s));
    expect(british).toEqual([]);
  });

  it("names the readiness groups the same way in the tour and on the matches page", () => {
    const tour = toEnglish("ระบบเทียบทักษะของคุณกับสิ่งที่แต่ละรายการต้องการ แล้วจัดเป็น “พร้อมท้าทาย” “ควรเตรียมตัวเพิ่มเติม” หรือ “เป้าหมายในอนาคต” พร้อมบอกเหตุผลทุกข้อ")!;
    for (const th of ["พร้อมท้าทาย", "ควรเตรียมตัวเพิ่มเติม", "เป้าหมายในอนาคต"]) {
      expect(tour).toContain(`“${toEnglish(th)}”`);
    }
  });

  it("translates the strings that were missing", () => {
    for (const th of [
      "ซ้ำกับรายการที่มีอยู่แล้ว",
      "เพิ่มลิงก์ได้ไม่เกิน 5 ลิงก์",
      "12 รายการ · ฉบับร่างรอตรวจ 3 รายการ",
      "สร้างค่ายแล้ว ยังเป็นฉบับร่าง ติ๊ก “เผยแพร่” เมื่อพร้อม",
      "ใช้ทำอะไร เช่น กรอกภายใน 20 ธ.ค. ทีมละ 1 ฟอร์ม (ไม่บังคับ)",
      "รวมงานแข่งขัน 2569 สำหรับนักเรียน นักศึกษา เปิดรับสมัคร",
      "รายละเอียดนี้แสดงเป็นภาษาไทยตามประกาศของผู้จัด",
    ]) {
      const en = toEnglish(th);
      expect(en, th).not.toBeNull();
      expect(en, th).not.toMatch(/[฀-๿]/);
    }
  });

  it("shows Buddhist-era years in listing titles as common-era years", () => {
    expect(toEnglish("รวมค่ายวิชาการ 2569 สำหรับนักเรียน นักศึกษา เปิดรับสมัคร")).toBe("Academic camps for students 2026: open for applications");
  });
});
