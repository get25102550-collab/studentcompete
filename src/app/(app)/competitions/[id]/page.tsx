import { CompetitionFeesFor } from "@/components/competitions/competition-fees";
import { CompetitionTracksFor } from "@/components/competitions/competition-tracks";
import { ScheduleList } from "@/components/competitions/competition-schedule";
import { getCompetitionSchedule } from "@/lib/data/competition-schedule";
import { CompetitionLinksFor } from "@/components/competitions/competition-links";
import { getCompetitionLinks } from "@/lib/data/competition-links";
import { applyTarget } from "@/lib/competitions/extra-links";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getAiSuggestedSkills } from "@/lib/data/ai-competition-skills";
import type { CompetitionForAi } from "@/lib/ai/competitions";
import type { LevelState } from "@/lib/domain/levels";
import { notFound } from "next/navigation";
import { CalendarClock, CircleAlert, ExternalLink, GraduationCap, MapPin, Users, Info } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { describeCompetition, getCompetition, getCompetitionGallery, profileForMatch, toMatchInput } from "@/lib/data/competitions";
import { getMyLevelMap } from "@/lib/data/skills";
import { matchCompetition } from "@/lib/domain/matching";
import { matchExplanationSchema } from "@/lib/ai/schemas";
import { aiConfigured } from "@/lib/ai/gemini";
import { thDate } from "@/lib/format";
import { Card, Ico, LinkButton, StatusBadge } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { PosterPlaceholder, RecommendationLabel, SkillComparison } from "@/components/ui/skill";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { BookmarkButton } from "@/components/competitions/bookmark-button";
import { AiButton } from "@/components/ai/ai-button";
import { AiBadge, AiDisclaimer } from "@/components/ai/ai-notice";
import { explainCompetitionMatch } from "../actions";
import { categoryLabel } from "@/lib/options";
import { ExploreBeacon } from "@/components/analytics/explore-beacon";
import { CompetitionGallery, PosterZoom } from "@/components/competitions/competition-gallery";
import { ListingDescription } from "@/components/i18n/listing-description";
import { THAI_STYLE_SINCE } from "@/lib/ai/thai-style";

export const metadata: Metadata = { title: "รายละเอียดการแข่งขัน" };

export default async function CompetitionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user, profile } = await requireOnboardedUser();
  const c = await getCompetition(id);
  if (!c) notFound();
  const supabase = await createClient();
  const [[input], levels, { data: bm }, { data: ai }, { data: teams }, gallery] = await Promise.all([
    toMatchInput([c]), getMyLevelMap(user.id),
    supabase.from("competition_bookmarks").select("competition_id").eq("user_id", user.id).eq("competition_id", id).maybeSingle(),
    supabase.from("ai_insights").select("output").eq("user_id", user.id).eq("kind", "competition_match").eq("subject_id", id).gte("created_at", THAI_STYLE_SINCE).maybeSingle(),
    supabase.from("teams").select("id,name,capacity,is_recruiting,team_members(user_id)").eq("competition_id", id).eq("is_recruiting", true).limit(6),
    getCompetitionGallery(id),
  ]);
  const m = matchCompetition(profileForMatch(profile), input, levels);
  const d = describeCompetition(c);
  const schedule = await getCompetitionSchedule(c.id);
  const apply = applyTarget(c.official_url, await getCompetitionLinks(c.id));
  const aiP = ai ? matchExplanationSchema.safeParse(ai.output) : null;

  return (
    <Page>
      <ExploreBeacon />
      <PageHeader eyebrow={categoryLabel(c.category)} title={c.title} description={c.organizer}
        meta={<div className="row" style={{ marginTop: 4 }}><StatusBadge status={m.status} />{m.recommendation && <RecommendationLabel type={m.recommendation} />}{c.is_sample && <span className="sc-badge sc-badge--warning">ตัวอย่างสมมติ ไม่ใช่การแข่งขันจริง</span>}</div>}
        actions={<><BookmarkButton competitionId={c.id} saved={!!bm} size="md" />{apply && <LinkButton href={apply.url} external iconRight={ExternalLink}>{apply.label}</LinkButton>}</>} />
      <TwoCol side={320}>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          <Card title="รายละเอียด">
            <ListingDescription table="competitions" id={c.id} text={c.description} />
            <div className="sc-meta" style={{ flexDirection: "column", gap: 8 }}>
              {!schedule.length && d.deadline && <span><Ico icon={CalendarClock} size={14} />ปิดรับสมัคร {d.deadline}</span>}
              {!schedule.length && c.starts_on && <span><Ico icon={CalendarClock} size={14} />เริ่มแข่งขัน {thDate(c.starts_on)}</span>}
              <span><Ico icon={Users} size={14} />{d.format}</span>
              <span><Ico icon={MapPin} size={14} />{d.location}</span>
              <span><Ico icon={GraduationCap} size={14} />{d.eligibility}{c.min_year || c.max_year ? ` · ชั้นปี ${c.min_year ?? 1}–${c.max_year ?? "ขึ้นไป"}` : ""}</span>
            </div>
            {c.eligibility_note && <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>เงื่อนไขเพิ่มเติม: <span lang="th" data-no-translate>{c.eligibility_note}</span></p>}
            <ScheduleList items={schedule} />
            <CompetitionTracksFor competitionId={c.id} />
            <CompetitionFeesFor competitionId={c.id} />
            <CompetitionLinksFor competitionId={c.id} />
            <p className="sc-body-sm sc-muted" style={{ margin: 0 }}><Ico icon={Info} size={12} /> ข้อมูลจากผู้จัด{c.source_checked_at ? ` ตรวจสอบล่าสุด ${thDate(c.source_checked_at)}` : ""} รายละเอียดอาจเปลี่ยนแปลง ตรวจสอบที่เว็บไซต์ทางการก่อนสมัคร</p>
          </Card>

          {gallery.length > 0 && (
            <Card title="ภาพเพิ่มเติม" subtitle="ภาพบรรยากาศ รางวัล และรายละเอียดอื่นจากผู้จัด แตะที่ภาพเพื่อดูขนาดเต็ม">
              <CompetitionGallery images={gallery} title={c.title} />
            </Card>
          )}

          <Card title="คุณมีสิทธิ์สมัครหรือไม่">
            {m.eligible ? <Alert tone="success" title="ตรงตามเงื่อนไขพื้นฐาน">ระดับการศึกษาและชั้นปีในโปรไฟล์ตรงกับเงื่อนไขที่ผู้จัดระบุ</Alert>
              : <Alert tone="warning" title="อาจไม่ตรงตามเงื่อนไข"><ul style={{ margin: 0, paddingLeft: 18 }}>{m.eligibilityIssues.map((x, i) => <li key={i}>{x}</li>)}</ul></Alert>}
          </Card>

          <Card title="ความพร้อมของคุณ" subtitle="เทียบระดับทักษะที่ประเมินแล้วกับที่การแข่งขันต้องการ">
            {m.readiness.length ? <SkillComparison rows={m.readiness.map((r) => ({ name: r.name, current: r.current, required: r.required }))} /> : (
              <Suspense fallback={<div className="estimate-box" aria-busy="true"><span className="sc-overline">ทักษะที่ AI แนะนำ</span><p className="sc-body-sm" style={{ margin: 0 }}>ผู้จัดไม่ได้ระบุทักษะที่ต้องการ AI กำลังวิเคราะห์จากรายละเอียดการแข่งขัน…</p></div>}>
                <AiSkillReadiness competitionId={c.id} userId={user.id} levels={levels} competition={{
                  title: c.title, organizer: c.organizer, category: c.category, description: c.description, eligibility_levels: c.eligibility_levels ?? [],
                  eligibility_note: c.eligibility_note, format: c.format, team_size_min: c.team_size_min, team_size_max: c.team_size_max,
                }} />
              </Suspense>
            )}
            <div className="stack-sm">
              <span className="sc-overline">เหตุผลของคำแนะนำ (คำนวณจากเกณฑ์ที่เปิดเผย)</span>
              <ul style={{ margin: 0, paddingLeft: 18 }}>{m.reasons.map((r, i) => <li key={i} className="sc-body-sm">{r}</li>)}</ul>
            </div>
            <div className="row"><LinkButton href={`/skills/gaps?competition=${c.id}`} variant="outline" size="sm">วางแผนพัฒนาทักษะที่ยังขาด</LinkButton></div>
          </Card>

          <Card title={<span className="row">AI วิเคราะห์แนวทางการแข่งขัน <AiBadge /></span>}>
            {aiP?.success ? (
              <div className="stack">
                <p style={{ margin: 0 }}>{aiP.data.why}</p>
                {aiP.data.prepare.length > 0 && <div><span className="sc-overline">สิ่งที่ควรเตรียม</span><ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{aiP.data.prepare.map((p, i) => <li key={i}>{p}</li>)}</ul></div>}
                <AiDisclaimer />
              </div>
            ) : aiConfigured() ? <AiButton action={explainCompetitionMatch.bind(null, c.id)}>ให้ AI อธิบาย</AiButton>
              : <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>AI ยังไม่ได้ตั้งค่า เหตุผลด้านบนคำนวณจากข้อมูลของคุณโดยตรง</p>}
          </Card>
        </div>
        <div className="stack">
          {c.poster_url ? <PosterZoom src={c.poster_url} title={c.title} /> : (
            <div style={{ position: "relative", aspectRatio: "3/4", borderRadius: 8, overflow: "hidden", border: "1px solid var(--color-border)" }}><PosterPlaceholder category={c.category} /></div>
          )}
          {c.format !== "individual" && (
            <Card title="ทีมที่กำลังหาสมาชิก" padding="compact" action={<LinkButton href={`/teams/new?competition=${c.id}`} variant="ghost" size="sm">ตั้งทีม</LinkButton>}>
              {teams?.length ? (
                <ul className="list-reset stack-sm">{teams.map((t) => <li key={t.id} className="row" style={{ justifyContent: "space-between" }}><a href={`/teams/${t.id}`}>{t.name}</a><span className="sc-body-sm sc-muted">{t.team_members.length}/{t.capacity} คน</span></li>)}</ul>
              ) : <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีทีมสำหรับการแข่งขันนี้</p>}
            </Card>
          )}
          {!m.eligible && <p className="row sc-body-sm sc-muted"><Ico icon={CircleAlert} size={14} />ตรวจสอบเงื่อนไขกับผู้จัดโดยตรงหากไม่แน่ใจ</p>}
        </div>
      </TwoCol>
    </Page>
  );
}

/**
 * When the organizer listed no skills: the skills AI suggests from the competition
 * details, compared with the student's assessed levels. Labelled as an AI
 * suggestion; it does not change the official requirements or the recommendation.
 */
async function AiSkillReadiness({ competitionId, userId, levels, competition }: {
  competitionId: string; userId: string; levels: Map<number, LevelState>; competition: CompetitionForAi;
}) {
  const skills = await getAiSuggestedSkills(competitionId, { competition, generateFor: userId });
  if (!skills.length) return <p className="sc-muted" style={{ margin: 0 }}>ผู้จัดไม่ได้ระบุทักษะที่ต้องการ</p>;
  return (
    <div className="estimate-box">
      <span className="sc-overline">ทักษะที่ AI แนะนำ <AiBadge>AI วิเคราะห์</AiBadge></span>
      <p className="sc-body-sm" style={{ margin: 0, color: "var(--color-info-text)" }}>ผู้จัดไม่ได้ระบุทักษะที่ต้องการ AI จึงวิเคราะห์จากรายละเอียดการแข่งขัน ใช้เป็นแนวทางเตรียมตัวเท่านั้น ยังไม่ผ่านการตรวจโดยผู้ดูแล และไม่ใช้คำนวณหมวดคำแนะนำ</p>
      <SkillComparison rows={skills.map((s) => ({ name: s.name, current: levels.get(s.skillId) ?? "none", required: s.required }))} />
      <ul style={{ margin: 0, paddingLeft: 18 }}>{skills.map((s) => <li key={s.skillId} className="sc-body-sm"><strong>{s.name}:</strong> {s.reason}</li>)}</ul>
    </div>
  );
}
