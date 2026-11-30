export type LevelTopics = {
  level: number;
  /** What a student at this level can do (from the published rubric). */
  canDo?: string;
  /** Approved learning objectives for this level: what the level test covers. */
  objectives: { name: string; topics: string[] }[];
};

export type PlannedStep = {
  resource_id: number | null;
  title: string;
  detail: string;
  step_kind: "learn" | "practice" | "evidence" | "reassess";
};

/** One line per sub-skill: "name: topic, topic". Students find their own learning materials. */
export function topicsText(t: LevelTopics | undefined, skillName: string): string {
  const lines = (t?.objectives ?? []).map((o) => (o.topics.length ? `${o.name}: ${o.topics.join(", ")}` : o.name));
  if (lines.length) return lines.join("\n");
  if (t?.canDo) return `ศึกษาให้ทำได้ตามนี้: ${t.canDo}`;
  return `ศึกษาพื้นฐาน${skillName}ให้ทำได้ตามเกณฑ์ของระดับนี้`;
}

/**
 * Deterministic learning path: what to study for each level between the current
 * level and the target (the topics the level test covers), then a practice/evidence
 * step, then the level test. Learning materials are left to the student.
 */
export function planLearningPath(opts: {
  skillName: string;
  fromLevel: number;
  targetLevel: number;
  levels: LevelTopics[];
  hasPracticalTask: boolean;
}): PlannedStep[] {
  const { fromLevel, targetLevel, skillName } = opts;
  const steps: PlannedStep[] = [];
  for (let l = Math.max(1, fromLevel + 1); l <= targetLevel; l++) {
    steps.push({ resource_id: null, title: `เรื่องที่ต้องศึกษาก่อนสอบระดับ ${l}`, detail: topicsText(opts.levels.find((x) => x.level === l), skillName), step_kind: "learn" });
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
