import type { Metadata } from "next";
import Link from "next/link";
import { requireOnboardedUser } from "@/lib/auth";
import { getCatalog, getMyEvidenceCounts, getMyLatestResults, getMySelfLevels } from "@/lib/data/skills";
import { evidenceTypeFor, levelName, toLevelState } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { Card, LinkButton } from "@/components/ui/core";
import { EvidenceTypeTag, SkillLevelBadge, SkillLevelIndicator } from "@/components/ui/skill";
import { Page, PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "รายงานทักษะ" };

export default async function SkillsPage() {
  const { user } = await requireOnboardedUser();
  const [{ domains }, results, ev, self] = await Promise.all([getCatalog(), getMyLatestResults(user.id), getMyEvidenceCounts(user.id), getMySelfLevels(user.id)]);
  return (
    <Page>
      <PageHeader title="รายงานทักษะ" description="ระดับทักษะตามกรอบสมรรถนะ 5 ด้าน แยกชัดเจนระหว่างระดับที่ประเมินตนเอง ระดับที่ผ่านการประเมิน และระดับที่มีหลักฐานรองรับ"
        actions={<><LinkButton href="/skills/gaps" variant="outline">ดูช่องว่างทักษะ</LinkButton><LinkButton href="/assessments">ทำแบบประเมิน</LinkButton></>} />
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
                  <SkillLevelIndicator level={lvl} label={s.name_th} />
                  <SkillLevelBadge level={lvl} size="sm" />
                </Link>
              );
            })}
          </div>
        </Card>
      ))}
    </Page>
  );
}
