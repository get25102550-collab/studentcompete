export const INTERESTS = [
  "เขียนโปรแกรม", "พัฒนาเว็บและแอป", "ปัญญาประดิษฐ์", "วิทยาการข้อมูล", "หุ่นยนต์", "อิเล็กทรอนิกส์", "คณิตศาสตร์",
  "วิทยาศาสตร์", "สิ่งแวดล้อม", "สุขภาพและการแพทย์", "ออกแบบ UX/UI", "ธุรกิจและสตาร์ทอัพ", "นวัตกรรมสังคม", "การนำเสนอ",
];
export const SKILL_GOALS = [
  "Python", "การวิเคราะห์ข้อมูล", "Machine Learning", "พัฒนาเว็บ", "อัลกอริทึม", "การแก้ปัญหา", "การออกแบบ UX/UI",
  "การนำเสนอ", "การทำงานเป็นทีม", "การเขียนเชิงวิชาการ", "ภาษาอังกฤษ",
];
export const CAREERS = [
  "นักพัฒนาซอฟต์แวร์", "นักวิทยาศาสตร์ข้อมูล", "วิศวกร", "นักออกแบบ", "นักวิจัย", "ผู้ประกอบการ", "แพทย์และสาธารณสุข", "ครูและการศึกษา", "ยังไม่แน่ใจ",
];
export const COMP_CATEGORIES = ["Data & AI", "Programming", "Innovation", "Academic", "Design", "Robotics", "Business", "Science", "Social Impact"];
/** Thai display names for the built-in competition categories (stored values stay English, so URLs and filters keep working). */
export const COMP_CATEGORY_TH: Record<string, string> = {
  "Data & AI": "ข้อมูลและ AI", Programming: "เขียนโปรแกรม", Innovation: "นวัตกรรม", Academic: "วิชาการ", Design: "ออกแบบ",
  Robotics: "หุ่นยนต์", Business: "ธุรกิจ", Science: "วิทยาศาสตร์", "Social Impact": "เพื่อสังคม",
};
export const categoryLabel = (c: string) => COMP_CATEGORY_TH[c] ?? c;
export const CAMP_CATEGORIES = ["วิทยาศาสตร์", "คณิตศาสตร์", "คอมพิวเตอร์และ AI", "วิศวกรรมศาสตร์", "แพทย์และสุขภาพ", "สถาปัตย์และการออกแบบ", "ธุรกิจและเศรษฐศาสตร์", "ภาษาและมนุษยศาสตร์", "สังคมศาสตร์และกฎหมาย", "สิ่งแวดล้อม", "อื่น ๆ"];
export const FORMAT_LABEL = { online: "ออนไลน์", onsite: "ออนไซต์", hybrid: "ไฮบริด" } as const;
export const COMP_FORMAT_LABEL = { individual: "แข่งเดี่ยว", team: "แข่งเป็นทีม", either: "เดี่ยวหรือทีม" } as const;
export const EDU_LABEL = { high_school: "นักเรียนมัธยม", university: "นักศึกษามหาวิทยาลัย" } as const;
export const EXPERIENCE_LABEL = { none: "ยังไม่เคยแข่ง", some: "เคยแข่ง 1–3 ครั้ง", experienced: "แข่งมาแล้วหลายครั้ง" } as const;
export const TEAM_PREF_LABEL = { individual: "แข่งเดี่ยว", team: "แข่งเป็นทีม", either: "ได้ทั้งสองแบบ" } as const;

export function yearLabel(level: "high_school" | "university" | null, year: number | null) {
  if (!year) return "";
  return level === "high_school" ? `ม.${year}` : `ปี ${year}`;
}
export function yearOptions(level: "high_school" | "university" | null) {
  return level === "high_school"
    ? [1, 2, 3, 4, 5, 6].map((y) => ({ value: y, label: `ม.${y}` }))
    : [1, 2, 3, 4, 5, 6, 7, 8].map((y) => ({ value: y, label: `ปี ${y}` }));
}
