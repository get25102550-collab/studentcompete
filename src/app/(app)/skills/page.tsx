import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireOnboardedUser } from "@/lib/auth";
import { getCatalog, getMyEvidenceCounts, getMyLatestResults, getMySelfLevels } from "@/lib/data/skills";
import { evidenceTypeFor, levelName, toLevelState } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { Card, LinkButton } from "@/components/ui/core";
import { EstimatedLevelBadge, EvidenceTypeTag, SkillLevelBadge, SkillLevelIndicator } from "@/components/ui/skill";
import { getLevelEstimates } from "@/lib/data/level-estimate";
import type { LevelEstimate } from "@/lib/ai/schemas";
import { Page, PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "รายงานทักษะ" };

export default async function SkillsPage() {
  const { user, profile } = await requireOnboardedUser();
  const [{ domains }, results, ev, self] = await Promise.all([getCatalog(), getMyLatestResults(user.id), getMyEvidenceCounts(user.id), getMySelfLevels(user.id)]);
  // Skills with portfolio evidence but no assessment get an estimated level. All missing
  // estimates are made in one AI call and saved; the page streams while it runs.
  const toEstimate = domains.flatMap((d) => d.skills).filter((s) => !results.get(s.id) && (ev.get(s.id) ?? 0) > 0);
  const estimates = getLevelEstimates(user.id, toEstimate, profile.education_level);
  return (
    <Page>
      <PageHeader title="รายงานทักษะ" description="ระดับทักษะตามกรอบสมรรถนะ 5 ด้าน แยกชัดเจนระหว่างระดับที่ประเมินตนเอง ระดับที่ผ่านการประเมิน และระดับที่มีหลักฐานรองรับ"
        actions={<><LinkButton href="/assessments">ทำแบบประเมิน</LinkButton></>} />
      {toEstimate.length > 0 && <p className="sc-body-sm" style={{ margin: 0, color: "var(--color-info-text)" }}>ระดับสีฟ้าเส้นประที่เขียนว่า “คาดการณ์” คือระดับที่ AI ประมาณจากหลักฐานในพอร์ตโฟลิโอ ยังไม่ใช่ระดับจริง ทำแบบประเมินเพื่อยืนยัน แล้วระดับจริงจะแสดงแทน</p>}
      {domains.map((d) => (
        <Card key={d.id} title={d.name_th} subtitle={d.name_en}>
          <div className="divided">
            {d.skills.map((s) => {
              const r = results.get(s.id);
              const lvl = toLevelState(r);
              const type = evidenceTypeFor({ assessed: !!r, evidenceCount: ev.get(s.id) ?? 0, selfReported: self.has(s.id) });
              return (
                <Link key={s.id} href={`/skills/${s.id}`} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr) auto", gap: 16, alignItems: "center", padding: "14px 0", textDecoration: "none", color: "inherit" }} className="skill-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{s.name_th}</div>
                    <div className="row sc-body-sm sc-muted" style={{ gap: 6 }}>
                      {type && <EvidenceTypeTag type={type} />}
                      {self.has(s.id) && <span>ประเมินตนเอง: {levelName(self.get(s.id) as 1)}</span>}
                      {r && <span>· ล่าสุด {thDate(r.created_at)}</span>}
                    </div>
                  </div>
                  {!r && (ev.get(s.id) ?? 0) > 0 ? (
                    <Suspense fallback={<><SkillLevelIndicator level={lvl} label={s.name_th} /><SkillLevelBadge level={lvl} size="sm" /></>}>
                      <EstimatedCells skill={s} estimates={estimates} />
                    </Suspense>
                  ) : (
                    <>
                      <SkillLevelIndicator level={lvl} label={s.name_th} />
                      <SkillLevelBadge level={lvl} size="sm" />
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        </Card>
      ))}
    </Page>
  );
}

/** Level cells for a skill that has evidence but no assessment: the AI estimate (labelled), or "not assessed". */
async function EstimatedCells({ skill, estimates }: { skill: { id: number; name_th: string }; estimates: Promise<Map<number, LevelEstimate>> }) {
  const e = (await estimates).get(skill.id);
  if (!e || e.estimated_level === 0) return <><SkillLevelIndicator level="none" label={skill.name_th} /><SkillLevelBadge level="none" size="sm" /></>;
  const l = e.estimated_level as 1 | 2 | 3;
  return <><SkillLevelIndicator level={l} estimated label={skill.name_th} /><EstimatedLevelBadge level={l} size="sm" /></>;
}
