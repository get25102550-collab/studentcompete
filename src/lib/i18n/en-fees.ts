// English for the competition application-fees feature ("ค่าใช้จ่ายในการสมัคร").
export const FEES_EXACT: Record<string, string> = {
  // Admin form
  "ค่าใช้จ่ายในการสมัคร": "Application fees",
  "แยกเป็นรายการย่อยได้ เช่น ค่าสมัครต่อคน ค่าสมัครต่อทีม ราคา Early Bird ใส่ 0 ถ้าฟรี เว้นจำนวนเงินว่างถ้าไม่มีราคาตายตัว (ไม่เกิน 10 รายการ)": "Split into items, e.g. fee per person, fee per team, early-bird price. Enter 0 if free, or leave the amount empty if there's no fixed price (up to 10 items)",
  "หัวข้อ เช่น ค่าสมัครต่อทีม": "Heading, e.g. Fee per team",
  "จำนวนเงิน (บาท) เช่น 500 หรือ 0 ถ้าฟรี": "Amount (baht), e.g. 500, or 0 if free",
  "รายละเอียด เช่น ชำระภายใน 15 ม.ค. รวมค่าอาหารแล้ว (ไม่บังคับ)": "Details, e.g. pay by 15 Jan, meals included (optional)",
  "เพิ่มค่าใช้จ่าย": "Add fee",
  "เพิ่มรายการอีก": "Add another item",
  "สมัครฟรี": "Free to apply",
  "ลบรายการนี้": "Remove this item",
  "เลื่อนรายการขึ้น": "Move item up",
  "เลื่อนรายการลง": "Move item down",
  "ใส่หัวข้อค่าใช้จ่ายทุกรายการ": "Give every fee item a heading",
  "หัวข้อค่าใช้จ่ายยาวได้ไม่เกิน 80 ตัวอักษร": "Fee headings can be up to 80 characters",
  "ใส่จำนวนเงินเป็นตัวเลข (บาท) หรือเว้นว่าง": "Enter the amount as a number (baht), or leave it empty",
  "ใส่จำนวนเงินเป็นจำนวนเต็ม (บาท)": "Enter the amount as a whole number (baht)",
  "จำนวนเงินต้องไม่ติดลบ": "The amount can't be negative",
  "จำนวนเงินมากเกินไป": "The amount is too large",
  "เพิ่มค่าใช้จ่ายได้ไม่เกิน 10 รายการ": "You can add up to 10 fee items",
  "ตรวจสอบค่าใช้จ่ายในการสมัครอีกครั้ง": "Please check the application fees",
  "บันทึกแล้ว (ยังบันทึกค่าใช้จ่ายในการสมัครไม่ได้ ต้องรัน migration ค่าใช้จ่ายในฐานข้อมูลก่อน)": "Saved (application fees weren't saved yet: the fees database migration needs to be run first)",
  "บันทึกแล้ว · บันทึกค่าใช้จ่ายในการสมัครไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง": "Saved · the application fees couldn't be saved. Please save again",

  // Common headings (suggestions in the form, shown as written on the page)
  "ค่าสมัครต่อคน": "Fee per person",
  "ค่าสมัครต่อทีม": "Fee per team",
  "ค่าสมัคร Early Bird": "Early-bird fee",
  "ค่าสมัครปกติ": "Regular fee",
  "ค่าสมัคร": "Application fee",
  "ค่าที่พัก": "Accommodation",
  "ค่าอาหาร": "Meals",
  "ค่าเดินทาง": "Travel",
  "ค่ามัดจำ": "Deposit",
  "ไม่มีค่าสมัคร": "No application fee",
};

export const FEES_PATTERNS: [string, string][] = [
  ["หัวข้อค่าใช้จ่ายที่ {}", "Fee {} heading"],
  ["จำนวนเงินรายการที่ {} (บาท)", "Fee {} amount (baht)"],
  ["รายละเอียดค่าใช้จ่ายที่ {}", "Fee {} details"],
  ["{*} บาท", "{} baht"],
  ["บันทึกแล้ว (ยังบันทึกค่าใช้จ่ายในการสมัครไม่ได้ ต้องรัน migration ค่าใช้จ่ายในฐานข้อมูลก่อน){}", "Saved (application fees weren't saved yet: the fees database migration needs to be run first){}"],
  ["บันทึกแล้ว · บันทึกค่าใช้จ่ายในการสมัครไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง{}", "Saved · the application fees couldn't be saved. Please save again{}"],
];
