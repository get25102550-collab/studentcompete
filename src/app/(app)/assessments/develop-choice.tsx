import Link from "next/link";
import { Route, X } from "@/components/ui/icons";
import { Ico } from "@/components/ui/core";
import { createLearningPath } from "@/app/(app)/skills/actions";
import { stopDeveloping } from "./actions";

/**
 * "Develop this skill": works towards the next assessment level and creates a learning
 * path of what to study first. A skill already chosen shows its goal and can be removed.
 */
export function DevelopChoice({ skillId, current, path, levels, canDo }: {
  skillId: number; current: number; path?: { id: string; target: number }; levels: number[]; canDo?: Record<string, { can_do?: string }>;
}) {
  const goal = (level: number) => canDo?.[String(level)]?.can_do;
  if (path) {
    return (
      <div className="develop-choice develop-choice--on">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="row sc-body-sm"><Ico icon={Route} size={14} />กำลังพัฒนาเพื่อทำแบบประเมินระดับ {path.target}</span>
          <span className="row" style={{ gap: 4 }}>
            <Link href="/learning-path" className="sc-btn sc-btn--ghost sc-btn--sm">ดูเส้นทางการเรียนรู้</Link>
            <form action={stopDeveloping}>
              <input type="hidden" name="path_id" value={path.id} />
              <button type="submit" className="sc-btn sc-btn--danger sc-btn--sm"><Ico icon={X} size={14} />เอาออก</button>
            </form>
          </span>
        </div>
        {goal(path.target) && <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>เมื่อเรียนจบ คุณจะ{goal(path.target)}</p>}
      </div>
    );
  }
  // Next level with a test if there is one, otherwise simply the next level (4 is the top).
  const next = levels.filter((l) => l > current).sort((x, y) => x - y)[0] ?? (current < 4 ? current + 1 : null);
  if (!next) return <p className="develop-choice sc-body-sm sc-muted" style={{ margin: 0 }}>ทักษะนี้อยู่ระดับสูงสุดแล้ว</p>;
  return (
    <form action={createLearningPath} className="develop-choice">
      <input type="hidden" name="skill_id" value={skillId} />
      <input type="hidden" name="target_level" value={next} />
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", flexWrap: "nowrap" }}>
        <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>
          {goal(next) ? <>เรียนเพื่อไประดับ {next}: {goal(next)}</> : <>เรียนเพื่อเตรียมทำแบบประเมินระดับ {next}</>}
        </p>
        <button type="submit" className="sc-btn sc-btn--outline sc-btn--sm" style={{ flex: "none" }}><Ico icon={Route} size={14} />เลือกพัฒนาทักษะนี้</button>
      </div>
    </form>
  );
}
