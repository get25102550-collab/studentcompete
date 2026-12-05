import type { Metadata } from "next";
import { CalendarClock, ClipboardCheck, Bookmark, Paperclip, Sparkles, Users, ArrowRight, GraduationCap, School, UserPlus } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { displayName } from "@/lib/action";
import { getLocale } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getMyEvidenceCounts, getMyLatestResults, getMyLevelMap } from "@/lib/data/skills";
import { describeCompetition, listCompetitions, profileForMatch, toMatchInput } from "@/lib/data/competitions";
import { matchCompetition } from "@/lib/domain/matching";
import { toLevelState } from "@/lib/domain/levels";
import { profileInsightSchema } from "@/lib/ai/schemas";
import { aiConfigured } from "@/lib/ai/gemini";
import { thDate } from "@/lib/format";
import { yearLabel } from "@/lib/options";
import { Badge, Card, Ico, LinkButton, StatCard } from "@/components/ui/core";
import { Alert, EmptyState, ProgressBar } from "@/components/ui/feedback";
import { CompetitionCard, SkillLevelBadge } from "@/components/ui/skill";
import { Grid, Page, PageHeader, SectionTitle, TwoCol } from "@/components/ui/page";
import { AiButton } from "@/components/ai/ai-button";
import { AiBadge, AiDisclaimer } from "@/components/ai/ai-notice";
import { generateProfileInsight } from "./actions";
import { THAI_STYLE_SINCE } from "@/lib/ai/thai-style";

export const metadata: Metadata = { title: "แดชบอร์ด" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await requireOnboardedUser();
  const locale = await getLocale();
  const supabase = await createClient();
  const [{ byId }, results, levels, evidence, comps, teams, bookmarks, paths, insight] = await Promise.all([
    getCatalog(), getMyLatestResults(user.id), getMyLevelMap(user.id), getMyEvidenceCounts(user.id), listCompetitions(),
    supabase.from("team_members").select("team_id, teams(name)").eq("user_id", user.id),
    supabase.from("competition_bookmarks").select("competition_id, competitions(title,deadline)").eq("user_id", user.id),
    supabase.from("learning_paths").select("id,skill_id,target_level,learning_path_steps(id,completed_at)").eq("user_id", user.id).is("archived_at", null),
    supabase.from("ai_insights").select("output,created_at").eq("user_id", user.id).eq("kind", "profile_analysis").gte("created_at", THAI_STYLE_SINCE).maybeSingle(),
  ]);

  const evidenceTotal = [...evidence.values()].reduce((a, b) => a + b, 0);
  const assessed = [...results.values()].filter((r) => r.status === "assessed").length;
  const matchInputs = await toMatchInput(comps.data);
  const mp = profileForMatch(profile);
  const matches = matchInputs
    .map((c, i) => ({ c: comps.data[i], m: matchCompetition(mp, c, levels) }))
    .filter((x) => x.m.recommendation)
    .sort((a, b) => b.m.score - a.m.score)
    .slice(0, 3);
  const soon = (bookmarks.data ?? [])
    .map((b) => b.competitions as unknown as { title: string; deadline: string | null } | null)
    .filter((c): c is { title: string; deadline: string } => !!c?.deadline && new Date(c.deadline) >= new Date(new Date().toDateString()))
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 4);
  const parsedInsight = insight.data ? profileInsightSchema.safeParse(insight.data.output) : null;
  const path = paths.data?.[0];
  const pathDone = path?.learning_path_steps.filter((s) => s.completed_at).length ?? 0;

  // deterministic next step
  let next = { title: "ทำแบบประเมินทักษะแรกของคุณ", reason: "ระดับทักษะของคุณยังไม่ถูกประเมิน การจับคู่การแข่งขันและทีมจะแม่นยำขึ้นเมื่อมีผลประเมิน", href: "/assessments", cta: "เลือกแบบประเมิน" };
  if (assessed > 0 && evidenceTotal === 0) next = { title: "เพิ่มหลักฐานให้ทักษะที่ประเมินแล้ว", reason: "ผลจากแบบทดสอบอย่างเดียวยังไม่ได้แสดงความสามารถเชิงปฏิบัติ การแนบโครงงานหรือผลงานทำให้ทักษะของคุณมีหลักฐานรองรับ", href: "/portfolio/evidence", cta: "เพิ่มหลักฐาน" };
  else if (assessed > 0 && !path) next = { title: "สร้างเส้นทางการเรียนรู้จากทักษะที่ควรพัฒนา", reason: "ดูว่าทักษะใดยังไม่ถึงระดับที่การแข่งขันต้องการ แล้วสร้างแผนพัฒนาทีละขั้น", href: "/skills/gaps", cta: "ดูทักษะที่ควรพัฒนา" };
  else if (path) next = { title: "ทำเส้นทางการเรียนรู้ต่อ", reason: `คุณทำไปแล้ว ${pathDone} จาก ${path.learning_path_steps.length} ขั้น`, href: "/learning-path", cta: "ทำต่อ" };

  return (
    <Page>
      <PageHeader
        title={locale === "en"
          // English mode greets with the English name; a Thai-only name is still shown as written.
          ? `Hello, ${profile.show_username && profile.username ? profile.username : (profile.full_name_en || profile.full_name)?.split(" ")[0] ?? ""}`
          : `สวัสดี ${displayName(profile)?.split(" ")[0] ?? ""}`}
        description="สรุปทักษะ การแข่งขัน และทีมของคุณในสัปดาห์นี้"
        meta={<div className="row" style={{ marginTop: 4 }}><Badge icon={profile.education_level === "university" ? GraduationCap : School}>{profile.education_level === "university" ? "นักศึกษามหาวิทยาลัย" : "นักเรียนมัธยม"} · {yearLabel(profile.education_level, profile.academic_year)}</Badge>{profile.institution && <span className="sc-body-sm sc-muted">{profile.institution}</span>}</div>}
        actions={<><LinkButton href="/assessments" variant="outline" icon={ClipboardCheck}>ทำแบบประเมินทักษะของคุณ</LinkButton><LinkButton href="/competitions/matches" icon={Sparkles}>ดูงานแข่งที่เหมาะสมกับคุณ</LinkButton></>}
      />
      {sp.welcome && <Alert tone="success" title="ตั้งค่าโปรไฟล์เสร็จแล้ว">ขั้นต่อไปคือทำแบบประเมินทักษะ เพื่อให้คำแนะนำอิงจากความสามารถจริงของคุณ</Alert>}
      {sp.password_updated && <Alert tone="success" title="เปลี่ยนรหัสผ่านแล้ว" />}

      <Grid min={200}>
        <StatCard label="ทักษะที่ประเมินแล้ว" value={assessed} icon={ClipboardCheck} caption={`จากทั้งหมด ${byId.size} ทักษะ`} />
        <StatCard label="หลักฐานพิสูจน์ทักษะ" value={evidenceTotal} icon={Paperclip} caption="รายการที่เชื่อมกับทักษะ" />
        <StatCard label="ทีมที่เข้าร่วม" value={teams.data?.length ?? 0} icon={Users} />
        <StatCard label="การแข่งขันที่บันทึกไว้" value={bookmarks.data?.length ?? 0} icon={Bookmark} caption={soon.length ? `${soon.length} รายการใกล้ปิดรับ` : undefined} />
      </Grid>

      <TwoCol>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          <section className="sc-card" style={{ gap: 12, borderColor: "var(--sc-navy-100)" }} data-reveal>
            <span className="sc-badge sc-badge--info" style={{ alignSelf: "flex-start" }}><Ico icon={ArrowRight} size={12} />ขั้นตอนถัดไป</span>
            <h3 className="sc-card__title" style={{ fontSize: 17 }}>{next.title}</h3>
            <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>{next.reason}</p>
            <div><LinkButton href={next.href} size="sm">{next.cta}</LinkButton></div>
          </section>

          <Card title={<span className="row">วิเคราะห์โปรไฟล์ของคุณ <AiBadge /></span>} subtitle="สรุปจากข้อมูลในบัญชีของคุณเท่านั้น">
            {parsedInsight?.success ? (
              <div className="stack">
                <p style={{ margin: 0 }}>{parsedInsight.data.summary}</p>
                {parsedInsight.data.strengths.length > 0 && <div className="stack-sm"><span className="sc-overline">จุดแข็งที่มีหลักฐาน</span><ul style={{ margin: 0, paddingLeft: 18 }}>{parsedInsight.data.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
                {parsedInsight.data.focus_areas.length > 0 && <div className="stack-sm"><span className="sc-overline">ควรโฟกัส</span><ul style={{ margin: 0, paddingLeft: 18 }}>{parsedInsight.data.focus_areas.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
                <div className="stack-sm"><span className="sc-overline">ขั้นตอนถัดไป</span><ul style={{ margin: 0, paddingLeft: 18 }}>{parsedInsight.data.next_steps.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
                <span className="sc-body-sm sc-muted">อัปเดตล่าสุด {thDate(insight.data!.created_at)}</span>
                <AiDisclaimer />
                <AiButton action={generateProfileInsight} variant="ghost">วิเคราะห์ใหม่</AiButton>
              </div>
            ) : (
              <div className="stack">
                <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>{aiConfigured() ? "ให้ AI สรุปจุดแข็ง ด้านที่ควรโฟกัส และขั้นตอนถัดไปจากโปรไฟล์และผลประเมินของคุณ" : "ยังไม่ได้ตั้งค่า AI บนเซิร์ฟเวอร์ ส่วนอื่นของแพลตฟอร์มใช้งานได้ตามปกติ"}</p>
                {aiConfigured() && <AiButton action={generateProfileInsight}>วิเคราะห์โปรไฟล์ด้วย AI</AiButton>}
              </div>
            )}
          </Card>

          <SectionTitle action={<LinkButton href="/competitions/matches" variant="ghost" size="sm" iconRight={ArrowRight}>ดูทั้งหมด</LinkButton>}>การแข่งขันที่เหมาะกับคุณ</SectionTitle>
          {matches.length ? (
            <Grid min={260}>
              {matches.map(({ c, m }) => {
                const d = describeCompetition(c);
                return <CompetitionCard key={c.id} href={`/competitions/${c.id}`} title={c.title} organizer={c.organizer} category={c.category} status={m.status}
                  deadline={d.deadline} format={d.format} recommendation={m.recommendation} poster={c.poster_url} sample={c.is_sample} />;
              })}
            </Grid>
          ) : (
            <Card><EmptyState title="ยังไม่มีการแข่งขันที่ตรงกับคุณ" description="ยังไม่มีการแข่งขันที่เปิดรับและตรงกับระดับการศึกษาของคุณ ลองดูรายการทั้งหมด" primary={<LinkButton href="/competitions" variant="outline" size="sm">ดูการแข่งขันทั้งหมด</LinkButton>} /></Card>
          )}
        </div>

        <div className="stack">
          <section className="sc-card ref-invite" data-reveal aria-labelledby="ref-invite-title">
            <div className="row" style={{ gap: 10, alignItems: "center" }}>
              <span className="ref-invite__icon"><Ico icon={UserPlus} size={18} /></span>
              <h3 className="sc-card__title" id="ref-invite-title">ชวนเพื่อนมาใช้ด้วยกัน</h3>
            </div>
            <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ชวนเพื่อนมาเป็นส่วนหนึ่งของ StudentCompete ไปด้วยกัน เพียงแชร์ลิงก์หรือรหัสแนะนำของคุณ เมื่อเพื่อนสมัครสมาชิกและยืนยันอีเมลสำเร็จ คุณจะได้รับ 50 Referral Points ต่อคน</p>
            <LinkButton href="/referrals" icon={UserPlus} block>เชิญเพื่อนมาสิ!</LinkButton>
            <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>เพียงให้เพื่อนเปิดลิงก์ของคุณ หรือกรอกรหัสแนะนำในหน้าสมัครสมาชิก ระบบจะบันทึกการแนะนำให้อัตโนมัติ</p>
          </section>
          <Card title="ภาพรวมทักษะ" action={<LinkButton href="/skills" variant="ghost" size="sm">รายงาน</LinkButton>}>
            {results.size === 0 ? (
              <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีผลประเมิน ทุกทักษะแสดงเป็น &quot;ยังไม่ได้ประเมิน&quot; จนกว่าคุณจะทำแบบประเมิน</p>
            ) : (
              <div className="stack-sm">
                {[...results.values()].slice(0, 6).map((r) => (
                  <div key={r.skill_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 14 }}>{byId.get(r.skill_id)?.name_th}</span>
                    <SkillLevelBadge level={toLevelState(r)} size="sm" />
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card title="ใกล้ถึงกำหนดสมัคร" subtitle="จากการแข่งขันที่คุณบันทึกไว้">
            {soon.length ? (
              <div className="sc-meta" style={{ flexDirection: "column", gap: 10 }}>
                {soon.map((s, i) => <span key={i}><Ico icon={CalendarClock} size={14} />{thDate(s.deadline, { day: "numeric", month: "short" })} · {s.title}</span>)}
              </div>
            ) : <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีการแข่งขันที่บันทึกไว้</p>}
          </Card>
          <Card title="เส้นทางการเรียนรู้" subtitle={path ? `${byId.get(path.skill_id)?.name_th} → ระดับ ${path.target_level}` : undefined}>
            {path ? (
              <>
                <ProgressBar label="ขั้นที่ทำแล้ว" value={pathDone} max={path.learning_path_steps.length} valueText={`${pathDone} จาก ${path.learning_path_steps.length}`} />
                <div><LinkButton href="/learning-path" variant="outline" size="sm">ทำต่อ</LinkButton></div>
              </>
            ) : <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีเส้นทาง สร้างได้จากหน้าทักษะที่ควรพัฒนา</p>}
          </Card>
        </div>
      </TwoCol>
    </Page>
  );
}
