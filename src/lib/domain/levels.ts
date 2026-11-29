export type LevelValue = 1 | 2 | 3 | 4;
/** A skill level as shown to students. */
export type LevelState = LevelValue | "insufficient" | "none";

export const LEVELS: { level: LevelValue; th: string; en: string; short: string }[] = [
  { level: 1, th: "เริ่มต้น", en: "Beginner", short: "เข้าใจแนวคิดหลักและทำตามขั้นตอนที่มีคำแนะนำได้" },
  { level: 2, th: "พื้นฐาน", en: "Basic", short: "ทำงานทั่วไปได้โดยมีคำแนะนำบ้าง" },
  { level: 3, th: "ปานกลาง", en: "Intermediate", short: "ประยุกต์ใช้ทักษะกับปัญหาจริงได้ด้วยตนเอง" },
  { level: 4, th: "ขั้นสูง", en: "Advanced", short: "รับมืองานซับซ้อนแบบปลายเปิดและแนะนำผู้อื่นได้" },
];

export function levelName(level: LevelState | null | undefined): string {
  if (level === "insufficient") return "หลักฐานไม่เพียงพอ";
  if (level === "none" || level == null) return "ยังไม่ได้ประเมิน";
  return LEVELS[level - 1].th;
}

export function toLevelState(result: { status: string; level: number | null } | null | undefined): LevelState {
  if (!result) return "none";
  if (result.status === "insufficient_evidence" || result.level == null) return "insufficient";
  return result.level as LevelValue;
}

export function numericLevel(state: LevelState): number {
  return typeof state === "number" ? state : 0;
}

export const EVIDENCE_TYPES = {
  self: { label: "ประเมินตนเอง", desc: "นักเรียนระบุเอง ยังไม่ได้ผ่านการประเมิน" },
  assessed: { label: "ผ่านการประเมิน", desc: "ระดับมาจากแบบประเมินของ StudentCompete" },
  evidence: { label: "มีหลักฐานรองรับ", desc: "ผ่านการประเมินและมีผลงานหรือหลักฐานที่แสดงทักษะนี้" },
  verified: { label: "ยืนยันแล้ว", desc: "ยืนยันโดยผู้จัดหรือสถาบัน (ยังไม่เปิดใช้งาน)" },
} as const;
export type EvidenceType = keyof typeof EVIDENCE_TYPES;

/** How a skill claim is supported. "verified" is never returned: no verification process exists yet. */
export function evidenceTypeFor(opts: { assessed: boolean; evidenceCount: number; selfReported: boolean }): EvidenceType | null {
  if (opts.assessed && opts.evidenceCount > 0) return "evidence";
  if (opts.assessed) return "assessed";
  if (opts.selfReported) return "self";
  return null;
}
