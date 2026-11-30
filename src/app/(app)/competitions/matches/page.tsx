import type { Metadata } from "next";
import { CircleCheckBig, Flag, TrendingUp } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { describeCompetition, listCompetitions, profileForMatch, toMatchInput } from "@/lib/data/competitions";
import { getMyLatestResults, getMyLevelMap } from "@/lib/data/skills";
import { matchCompetition, type RecommendationType } from "@/lib/domain/matching";
import { Card, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { CompetitionCard } from "@/components/ui/skill";
import { Grid, Page, PageHeader, SectionTitle } from "@/components/ui/page";

export const metadata: Metadata = { title: "การแข่งขันที่เหมาะกับคุณ" };
const SECTIONS: { type: RecommendationType; title: string; desc: string; icon: typeof Flag }[] = [
  { type: "ready", title: "พร้อมท้าทาย", desc: "ทักษะที่ประเมินแล้วถึงเกณฑ์ที่การแข่งขันต้องการ", icon: CircleCheckBig },
  { type: "growth", title: "ควรเตรียมตัวเพิ่มเติม", desc: "ขาดอีกเล็กน้อย หรือมีบางทักษะที่ยังไม่ได้ประเมิน เหมาะใช้เป็นเป้าหมายพัฒนา", icon: TrendingUp },
  { type: "future", title: "เป้าหมายในอนาคต", desc: "ยังห่างจากเกณฑ์หลายระดับ วางแผนพัฒนาระยะยาว", icon: Flag },
];

export default async function MatchesPage() {
  const { user, profile } = await requireOnboardedUser();
  const [{ data: rows }, levels, results] = await Promise.all([listCompetitions(), getMyLevelMap(user.id), getMyLatestResults(user.id)]);
  const inputs = await toMatchInput(rows);
  const all = rows.map((c, i) => ({ c, m: matchCompetition(profileForMatch(profile), inputs[i], levels) })).filter((x) => x.m.recommendation).sort((a, b) => b.m.score - a.m.score);

  return (
    <Page>
      <PageHeader title="การแข่งขันที่เหมาะกับคุณ" description="คำนวณจากระดับการศึกษา ชั้นปี ระดับทักษะที่ประเมินแล้ว และความสนใจของคุณ ทุกคำแนะนำมีเหตุผลกำกับ" />
      {results.size === 0 && <Alert tone="info" title="ยังไม่มีผลประเมินทักษะ" action={<LinkButton href="/assessments" size="sm">ทำแบบประเมิน</LinkButton>}>ตอนนี้ระบบจับคู่จากเงื่อนไขการสมัครและความสนใจเท่านั้น ผลประเมินจะทำให้จัดหมวดความพร้อมได้แม่นยำขึ้น</Alert>}
      {all.length === 0 && <Card><EmptyState title="ยังไม่มีการแข่งขันที่ตรงกับคุณ" description="ยังไม่มีการแข่งขันที่เปิดรับและตรงกับระดับการศึกษาของคุณ" primary={<LinkButton href="/competitions" variant="outline" size="sm">ดูทั้งหมด</LinkButton>} /></Card>}
      {SECTIONS.map((s) => {
        const list = all.filter((x) => x.m.recommendation === s.type);
        if (!list.length) return null;
        return (
          <section key={s.type} className="stack" data-reveal>
            <SectionTitle>{s.title} <span className="sc-body-sm sc-muted" style={{ fontWeight: 400 }}>({list.length})</span></SectionTitle>
            <p className="sc-body-sm sc-secondary" style={{ margin: "-8px 0 0" }}>{s.desc}</p>
            <Grid min={240}>
              {list.map(({ c, m }) => {
                const d = describeCompetition(c);
                return <CompetitionCard key={c.id} href={`/competitions/${c.id}`} title={c.title} organizer={c.organizer} category={c.category} status={m.status} deadline={d.deadline}
                  format={d.format} recommendation={m.recommendation} poster={c.poster_url} sample={c.is_sample} reason={m.reasons.slice(0, 2).join(" · ")} />;
              })}
            </Grid>
          </section>
        );
      })}
    </Page>
  );
}
