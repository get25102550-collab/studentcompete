// English for competition categories/tracks ("ประเภทการแข่งขัน").
export const TRACKS_EXACT: Record<string, string> = {
  "ประเภทหรือหัวข้อการแข่งขันและกำหนดการ": "Categories or topics and schedule",
  "ใช้เมื่องานนี้มีการแข่งหลายประเภท หลายหัวข้อ หรือหลายรุ่น และแต่ละแบบมีวันปิดรับสมัครหรือวันแข่งต่างกัน ถ้าเว้นว่าง AI จะลองกรอกให้จากโปสเตอร์และลิงก์ตอนตรวจข้อมูล (ไม่เกิน 10 รายการ)": "Use this when the competition has several categories, topics or divisions with different closing or event dates. If left empty, the AI tries to fill it from the poster and links when it checks the data (up to 10 items)",
  "ชื่อประเภทหรือหัวข้อ เช่น ระดับมัธยมปลาย ประเภททีม หรือหัวข้อ Smart City": "Category or topic name, e.g. Upper secondary, Team, or the Smart City topic",
  "วันแข่ง (วันแรก)": "Event date (first day)",
  "ถึงวันที่ (ถ้ามี)": "Until (if any)",
  "รายละเอียด เช่น ม.4–ม.6 ทีมละ 3 คน รอบชิงที่กรุงเทพฯ (ไม่บังคับ)": "Details, e.g. M.4–M.6, teams of 3, final in Bangkok (optional)",
  "เพิ่มประเภทอีก": "Add another category",
  "เพิ่มประเภทการแข่งขัน": "Add a category",
  "ใส่ชื่อประเภทการแข่งขันทุกรายการ": "Give every category a name",
  "ชื่อประเภทการแข่งขันยาวได้ไม่เกิน 120 ตัวอักษร": "Category names can be up to 120 characters",
  "รายละเอียดประเภทการแข่งขันยาวได้ไม่เกิน 300 ตัวอักษร": "Category details can be up to 300 characters",
  "วันสิ้นสุดต้องไม่ก่อนวันเริ่มแข่ง": "The end date can't be before the start date",
  "ใส่วันที่ให้ถูกต้อง": "Enter a valid date",
  "เพิ่มประเภทการแข่งขันได้ไม่เกิน 10 รายการ": "You can add up to 10 categories",
  "ตรวจสอบประเภทการแข่งขันอีกครั้ง": "Please check the categories",
};
export const TRACKS_PATTERNS: [string, string][] = [
  ["ชื่อประเภทการแข่งขันที่ {}", "Category {} name"],
  ["รายละเอียดประเภทการแข่งขันที่ {}", "Category {} details"],
  ["ปิดรับสมัคร {*} · วันแข่ง {*}", "Closes {} · Event {}"],
  ["วันแข่ง {*}", "Event {}"],
  ["บันทึกแล้ว (ยังบันทึกประเภทการแข่งขันไม่ได้ ต้องรัน migration ประเภทการแข่งขันในฐานข้อมูลก่อน){}", "Saved (categories weren't saved yet: the categories database migration needs to be run first){}"],
  ["บันทึกแล้ว · บันทึกประเภทการแข่งขันไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง{}", "Saved · the categories couldn't be saved. Please save again{}"],
];
