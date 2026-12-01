import type { Metadata } from "next";
import Link from "next/link";
import { Target } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getMyLevelMap } from "@/lib/data/skills";
import { listCompetitions } from "@/lib/data/competitions";
import { getAiSuggestedSkillsMany } from "@/lib/data/ai-competition-skills";
import { AiBadge } from "@/components/ai/ai-notice";
import { numericLevel } from "@/lib/domain/levels";
import { competitionStatus } from "@/lib/domain/matching";
import { Card, Ico, LinkButton } from "@/components/ui/core";
import { EmptyState } from "@/components/ui/feedback";
import { SkillComparison } from "@/components/ui/skill";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { createLearningPath } from "../actions";

export const metadata: Metadata = { title: "ทักษะที่ควรพัฒนา" };

export default async function GapsPage({ searchParams }: { searchParams: Promise<{ competition?: string }> }) {
  const sp = await searchParams;
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ byId }, levels, comps, { data: bm }] = await Promise.all([
    getCatalog(), getMyLevelMap(user.id), listCompetitions(), supabase.from("competition_bookmarks").select("competition_id").eq("user_id", user.id),
  ]);
  const saved = new Set((bm ?? []).map((b) => b.competition_id));
  const open = comps.data.filter((c) => competitionStatus(c.deadline) !== "closed");
  // Competitions without official skills can still be compared using the AI's suggested skills (labelled).
  const aiSkills = await getAiSuggestedSkillsMany(open.filter((c) => !c.competition_requirements.length).map((c) => c.id));
  type Req = { skill_id: number; required_level: number };
  const reqsOf = (c: (typeof open)[number]): { list: Req[]; ai: boolean } => c.competition_requirements.length
    ? { list: c.competition_requirements, ai: false }
    : { list: (aiSkills.get(c.id) ?? []).map((s) => ({ skill_id: s.skillId, required_level: s.required })), ai: true };
  const candidates = open.filter((c) => reqsOf(c).list.length)
    .sort((a, b) => Number(saved.has(b.id)) - Number(saved.has(a.id)) || Number(reqsOf(a).ai) - Number(reqsOf(b).ai));
  const selected = candidates.find((c) => c.id === sp.competition) ?? candidates[0];
  const selectedReqs = selected ? reqsOf(selected) : { list: [], ai: false };
  const rows = selectedReqs.list.map((r) => ({ skillId: r.skill_id, name: byId.get(r.skill_id)?.name_th ?? "", current: levels.get(r.skill_id) ?? ("none" as const), required: r.required_level }));
  const gaps = rows.filter((r) => numericLevel(r.current) < r.required);

  return (
    <Page>
      <PageHeader title="ทักษะที่ควรพัฒนา" description="เทียบระดับทักษะปัจจุบันกับสิ่งที่การแข่งขันต้องการ แล้วสร้างเส้นทางพัฒนาเฉพาะทักษะที่ขาด" />
      {!selected ? (
        <Card><EmptyState icon={Target} title="ยังไม่มีการแข่งขันที่ระบุทักษะที่ต้องการ" description="เมื่อมีการแข่งขันที่ผู้ดูแลระบุทักษะไว้ คุณจะเปรียบเทียบได้ที่นี่" primary={<LinkButton href="/skills" variant="outline" size="sm">ดูรายงานทักษะ</LinkButton>} /></Card>
      ) : (
        <TwoCol side={320}>
          <Card title={selected.title} subtitle={`${selected.organizer}${saved.has(selected.id) ? " · บันทึกไว้" : ""}`} action={<LinkButton href={`/competitions/${selected.id}`} variant="ghost" size="sm">รายละเอียด</LinkButton>}>
            {selectedReqs.ai && <p className="sc-body-sm" style={{ margin: 0, color: "var(--color-info-text)" }}><AiBadge>AI แนะนำ</AiBadge> ผู้จัดไม่ได้ระบุทักษะ ทักษะด้านล่าง AI วิเคราะห์จากรายละเอียดการแข่งขัน ยังไม่ผ่านการตรวจโดยผู้ดูแล</p>}
            <SkillComparison rows={rows} />
            {gaps.length > 0 ? (
              <div className="stack-sm">
                <span className="sc-overline">สร้างเส้นทางการเรียนรู้</span>
                <div className="row">
                  {gaps.map((g) => (
                    <form key={g.skillId} action={createLearningPath}>
                      <input type="hidden" name="skill_id" value={g.skillId} />
                      <input type="hidden" name="target_level" value={g.required} />
                      <button type="submit" className="sc-btn sc-btn--outline sc-btn--sm"><Ico icon={Target} size={14} />{g.name} → ระดับ {g.required}</button>
                    </form>
                  ))}
                </div>
              </div>
            ) : <p className="sc-body-sm" style={{ margin: 0, color: "var(--color-success-text)" }}>ทักษะที่ประเมินแล้วผ่านเกณฑ์ทุกข้อ</p>}
          </Card>
          <Card title="เลือกการแข่งขัน" padding="compact">
            <ul className="list-reset stack-sm">
              {candidates.map((c) => (
                <li key={c.id}>
                  <Link href={`/skills/gaps?competition=${c.id}`} aria-current={c.id === selected.id ? "true" : undefined} className="row sc-body-sm" style={{ fontWeight: c.id === selected.id ? 600 : 400, color: c.id === selected.id ? "var(--color-text-heading)" : undefined }}>
                    {c.title}{saved.has(c.id) && <span className="sc-badge sc-badge--neutral sc-badge--sm">บันทึกไว้</span>}{reqsOf(c).ai && <span className="sc-badge sc-badge--info sc-badge--sm">AI แนะนำ</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </TwoCol>
      )}
    </Page>
  );
}
