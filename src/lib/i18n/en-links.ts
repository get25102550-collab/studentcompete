// English for the competition extra-links feature (Google Form, Facebook, LINE… links).
export const LINKS_EXACT: Record<string, string> = {
  // Admin form
  "ลิงก์อื่นที่เกี่ยวข้อง": "Other related links",
  "เช่น Google Form สมัครหรือส่งผลงาน เพจ Facebook กลุ่ม LINE หรือไฟล์กติกา ใส่หัวข้อให้ชัดว่าลิงก์นี้ใช้ทำอะไร (ไม่เกิน 8 ลิงก์)": "For example a Google Form to apply or submit work, a Facebook page, a LINE group or a rules file. Give each link a clear heading that says what it's for (up to 8 links)",
  "เพิ่มลิงก์": "Add link",
  "เพิ่มลิงก์อีก": "Add another link",
  "ลบลิงก์นี้": "Remove this link",
  "เลื่อนลิงก์ขึ้น": "Move link up",
  "เลื่อนลิงก์ลง": "Move link down",
  "ใช้ทำอะไร เช่น กรอกภายใน 20 ธ.ค. ทีมละ 1 ฟอร์ม (ไม่บังคับ)": "What it's for, e.g. fill in by 20 Dec, one form per team (optional)",
  "สมัครแข่งขัน": "Apply to compete",
  "ส่งผลงาน": "Submit work",
  "กติกาและรายละเอียด": "Rules and details",
  "กลุ่มติดต่อผู้จัด": "Contact group with organizer",
  "ประกาศผล": "Results",
  "ถาม-ตอบ": "Q&A",
  "ชื่อลิงก์ยาวได้ไม่เกิน 80 ตัวอักษร": "Link headings can be up to 80 characters",
  "ลิงก์ต้องขึ้นต้นด้วย https://": "Links must start with https://",
  "คำอธิบายยาวได้ไม่เกิน 200 ตัวอักษร": "Notes can be up to 200 characters",
  "เพิ่มลิงก์ได้ไม่เกิน 8 ลิงก์": "You can add up to 8 links",
  "ตรวจสอบลิงก์เพิ่มเติมอีกครั้ง": "Please check the extra links",
  "บันทึกแล้ว (ยังบันทึกลิงก์เพิ่มเติมไม่ได้ ต้องรัน migration ลิงก์เพิ่มเติมในฐานข้อมูลก่อน)": "Saved (extra links weren't saved yet: the links database migration needs to be run first)",
  "บันทึกแล้ว · บันทึกลิงก์เพิ่มเติมไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง": "Saved · the extra links couldn't be saved. Please save again",

  // Default headings when the admin left one blank
  "แบบฟอร์ม Google Form": "Google Form",
  "เพจ Facebook": "Facebook page",
  "วิดีโอ YouTube": "YouTube video",
  "เอกสารเพิ่มเติม": "More documents",
  "ลิงก์เพิ่มเติม": "More info",

  // Official website optional
  "แหล่งข้อมูลจริงของผู้จัด ถ้างานนี้มีแค่ฟอร์มสมัคร เว้นว่างไว้แล้วใส่ลิงก์ฟอร์มในช่องลิงก์อื่นด้านล่าง": "The organizer's real source. If this competition only has an application form, leave this empty and add the form under other links below",
  "ใส่เว็บไซต์ทางการ หรือเพิ่มลิงก์อื่นอย่างน้อย 1 ลิงก์ เช่น Google Form สมัครแข่งขัน": "Add the official website, or at least one other link such as the Google Form to apply",
  "สมัครผ่านแบบฟอร์ม": "Apply via form",
  "(ไม่พบลิงก์ทางการ ใส่ได้ตอนอนุมัติ หรือเพิ่มลิงก์ฟอร์มสมัครทีหลังในหน้าแก้ไข)": "(no official link found; add one when approving, or add an application form link later on the edit page)",
  "ไม่พบลิงก์ทางการในเอกสาร ใส่ได้เลย หรือเว้นว่างแล้วเพิ่มลิงก์ฟอร์มสมัครในหน้าแก้ไข": "No official link in the document. Add one now, or leave it empty and add an application form link on the edit page",
  "https:// ลิงก์ทางการ (ไม่บังคับ)": "https:// official link (optional)",

  // Competition pages
  "ลิงก์ที่เกี่ยวข้อง": "Related links",
  "(เปิดในแท็บใหม่)": "(opens in a new tab)",
};

export const LINKS_PATTERNS: [string, string][] = [
  ["หัวข้อลิงก์ที่ {}", "Link {} heading"],
  ["ลิงก์ที่ {}", "Link {}"],
  ["คำอธิบายลิงก์ที่ {}", "Link {} note"],
  ["หัวข้อ เช่น {}", "Heading, e.g. {}"],
  ["บันทึกแล้ว (ยังบันทึกลิงก์เพิ่มเติมไม่ได้ ต้องรัน migration ลิงก์เพิ่มเติมในฐานข้อมูลก่อน){}", "Saved (extra links weren't saved yet: the links database migration needs to be run first){}"],
  ["บันทึกแล้ว · บันทึกลิงก์เพิ่มเติมไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง{}", "Saved · the extra links couldn't be saved. Please save again{}"],
];
