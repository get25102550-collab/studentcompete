import Link from "next/link";
import { Route } from "@/components/ui/icons";
import { Ico } from "@/components/ui/core";
import { createLearningPath } from "@/app/(app)/skills/actions";

/**
 * "Develop this skill": the student picks which assessment level to work towards.
 * It creates a learning path that lists what to study before taking that assessment.
 */
export function DevelopChoice({ skillId, current, target, levels }: { skillId: number; current: number; target?: number; levels: number[] }) {
  if (target) {
    return (
      <div className="develop-choice develop-choice--on">
        <span className="row sc-body-sm"><Ico icon={Route} size={14} />กำลังพัฒนาเพื่อทำแบบประเมินระดับ {target}</span>
        <Link href="/learning-path" className="sc-btn sc-btn--ghost sc-btn--sm">ดูเส้นทางการเรียนรู้</Link>
      </div>
    );
  }
  // Levels this skill can be assessed at (tests confirm up to 3), above the current level.
  const options = [...new Set(levels.length ? levels : [1, 2, 3])].filter((l) => l > current).sort();
  if (!options.length) return null;
  return (
    <form action={createLearningPath} className="develop-choice">
      <input type="hidden" name="skill_id" value={skillId} />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <label className="row sc-body-sm" style={{ gap: 6 }}>
          เป้าหมาย
          <span className="sc-control sc-control--select sc-control--sm">
            <select name="target_level" defaultValue={options[0]} aria-label="ระดับของแบบประเมินที่อยากทำ">
              {options.map((l) => <option key={l} value={l}>แบบประเมินระดับ {l}</option>)}
            </select>
          </span>
        </label>
        <button type="submit" className="sc-btn sc-btn--outline sc-btn--sm"><Ico icon={Route} size={14} />เลือกพัฒนาทักษะนี้</button>
      </div>
      <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>
        ระบบจะสร้างเส้นทางการเรียนรู้ให้ ว่าต้องศึกษาอะไรก่อนจึงจะพร้อมทำแบบประเมินระดับที่เลือก พร้อมแหล่งเรียนรู้ฟรีและติดตามความคืบหน้าได้
      </p>
    </form>
  );
}
