export type Resource = {
  id: number;
  title: string;
  provider: string;
  kind: string;
  level_from: number;
  level_to: number;
  education_level: "high_school" | "university" | null;
};

export type PlannedStep = {
  resource_id: number | null;
  title: string;
  detail: string;
  step_kind: "learn" | "practice" | "evidence" | "reassess";
};

/**
 * Deterministic learning path: resources that cover the gap from the current
 * level to the target, then a practice/evidence step, then reassessment.
 */
export function planLearningPath(opts: {
  skillName: string;
  fromLevel: number;
  targetLevel: number;
  resources: Resource[];
  educationLevel: "high_school" | "university" | null;
  hasPracticalTask: boolean;
}): PlannedStep[] {
  const { fromLevel, targetLevel, skillName } = opts;
  const suitable = opts.resources
    .filter((r) => r.level_to > fromLevel && r.level_from <= Math.max(fromLevel, 0) + 1)
    .filter((r) => !r.education_level || !opts.educationLevel || r.education_level === opts.educationLevel)
    .sort((a, b) => a.level_from - b.level_from || a.level_to - b.level_to)
    .slice(0, 3);

  const steps: PlannedStep[] = suitable.map((r) => ({
    resource_id: r.id,
    title: r.title,
    detail: `${r.provider} · ครอบคลุมระดับ ${Math.max(r.level_from, 1)}–${r.level_to}`,
    step_kind: "learn",
  }));
  if (!steps.length) {
    steps.push({ resource_id: null, title: `ทบทวนพื้นฐาน${skillName}`, detail: "ยังไม่มีแหล่งเรียนรู้ที่คัดไว้สำหรับช่วงระดับนี้ ใช้แหล่งที่ครูหรือที่ปรึกษาแนะนำ", step_kind: "learn" });
  }
  steps.push(
    opts.hasPracticalTask
      ? { resource_id: null, title: "ส่งงานปฏิบัติเพื่อให้ผู้ตรวจประเมิน", detail: "งานปฏิบัติเป็นหลักฐานที่ช่วยยืนยันความสามารถจริง และจำเป็นสำหรับระดับ 4", step_kind: "practice" }
      : { resource_id: null, title: "ทำโครงงานเล็ก ๆ ที่ใช้ทักษะนี้", detail: "บันทึกเป็นผลงานในพอร์ตโฟลิโอและแนบเป็นหลักฐานของทักษะ", step_kind: "evidence" },
    { resource_id: null, title: "แนบหลักฐานในพอร์ตโฟลิโอ", detail: "เชื่อมโครงงานหรือใบประกาศกับทักษะนี้", step_kind: "evidence" },
    { resource_id: null, title: `ทำแบบประเมินทักษะระดับ ${targetLevel}`, detail: "ทำขั้นด้านบนครบแล้ว คุณพร้อมทำแบบประเมินระดับนี้ ผลเดิมจะถูกเก็บไว้ในประวัติ ไม่ถูกเขียนทับ", step_kind: "reassess" },
  );
  return steps;
}
