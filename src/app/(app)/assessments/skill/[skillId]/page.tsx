import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TrendingUp, ClipboardCheck } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getMyLatestResults } from "@/lib/data/skills";
import { getSkillContent } from "@/lib/data/skill-content";
import { levelName, numericLevel, toLevelState } from "@/lib/domain/levels";
import { Badge, Card, LinkButton } from "@/components/ui/core";
import { SkillLevelBadge } from "@/components/ui/skill";
import { Page, PageHeader } from "@/components/ui/page";
import { DevelopChoice } from "../../develop-choice";

export const metadata: Metadata = { title: "เนื้อหาทักษะ" };

export default async function SkillContentPage({ params }: { params: Promise<{ skillId: string }> }) {
  const { skillId } = await params;
  const { user } = await requireOnboardedUser();
  const { byId, domains } = await getCatalog();
  const skill = byId.get(Number(skillId));
  if (!skill) notFound();
  const supabase = await createClient();
  const [levels, results, { data: path }] = await Promise.all([
    getSkillContent(skill.id),
    getMyLatestResults(user.id),
    supabase.from("learning_paths").select("id,target_level").eq("user_id", user.id).eq("skill_id", skill.id).is("archived_at", null).maybeSingle(),
  ]);
  const level = toLevelState(results.get(skill.id));
  const current = numericLevel(level);
  const domain = domains.find((d) => d.id === skill.domain_id);
  const canDo = Object.fromEntries(levels.map((l) => [String(l.level), { can_do: l.canDo }]));

  return (
    <Page>
      <PageHeader eyebrow={domain?.name_th} title={skill.name_th}
        description={skill.description_th}
        meta={<div className="row" style={{ marginTop: 4 }}><SkillLevelBadge level={level} /></div>}
        actions={<>
          <LinkButton href="/assessments" icon={ClipboardCheck}>ไปทำแบบประเมิน</LinkButton>
          <LinkButton href={`/skills/${skill.id}`} variant="outline" icon={TrendingUp}>ผลของฉัน</LinkButton>
        </>} />
      <Card title="ทักษะนี้คืออะไร">
        <p style={{ margin: 0 }}>{skill.description_th}</p>
        <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ด้านล่างคือเนื้อหาที่แบบประเมินแต่ละระดับวัด ใช้เป็นรายการหัวข้อที่ต้องศึกษา ส่วนแหล่งเรียนรู้เลือกได้เองตามที่สะดวก</p>
      </Card>
      <div className="level-content">
        {levels.map((l) => (
          <Card key={l.level}
            title={<span className="row">ระดับ {l.level} · {levelName(l.level as 1)}{current >= l.level && <Badge size="sm" tone="success">ผ่านแล้ว</Badge>}{path?.target_level === l.level && <Badge size="sm" tone="info">กำลังพัฒนา</Badge>}</span>}
            subtitle={l.test ? `แบบประเมิน ${l.test.questions} ข้อ${l.test.minutes ? ` · ${l.test.minutes} นาที` : ""} · ต้องได้ ${l.test.passPct}% ขึ้นไป` : l.level === 4 ? "ประเมินจากงานปฏิบัติที่ผ่านการตรวจ" : undefined}>
            <div className="stack-sm">
              {l.canDo && <div><span className="sc-overline">ผ่านระดับนี้แล้วจะทำได้</span><p style={{ margin: "4px 0 0" }}>{l.canDo}</p></div>}
              <div>
                <span className="sc-overline">เนื้อหาที่ออกสอบ</span>
                {l.objectives.length ? (
                  <ul className="level-content__topics" style={{ marginTop: 6 }}>
                    {l.objectives.map((o, i) => (
                      <li key={i}>
                        <strong>{o.name}</strong> <span className="sc-body-sm sc-secondary">{o.description}</span>
                        {o.topics.length > 0 && <div className="level-content__tags">{o.topics.map((t) => <Badge key={t} size="sm">{t}</Badge>)}</div>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="sc-body-sm sc-muted" style={{ margin: "4px 0 0" }}>ยังไม่มีรายการหัวข้อย่อยของระดับนี้ ใช้เกณฑ์ “ผ่านระดับนี้แล้วจะทำได้” ด้านบนเป็นแนวทาง</p>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Card>
        <DevelopChoice skillId={skill.id} current={current} levels={levels.filter((l) => l.test).map((l) => l.level)}
          path={path ? { id: path.id, target: path.target_level } : undefined} canDo={canDo} />
      </Card>
    </Page>
  );
}
