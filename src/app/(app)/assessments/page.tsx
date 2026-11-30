import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, FolderCheck, Puzzle, SquareTerminal } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getMyLatestResults } from "@/lib/data/skills";
import { numericLevel, toLevelState } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { Card, Ico, LinkButton } from "@/components/ui/core";
import { SkillLevelBadge } from "@/components/ui/skill";
import { Page, PageHeader } from "@/components/ui/page";
import { BankRowsView, loadBankRows } from "./bank-section";
import { DevelopChoice } from "./develop-choice";
import { skillRelevance } from "@/lib/domain/interest-skills";

export const metadata: Metadata = { title: "แบบประเมินทักษะ" };

export default async function AssessmentsPage() {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ domains }, results, bank, { data: assessments }, { data: subs }, { data: paths }] = await Promise.all([
    getCatalog(), getMyLatestResults(user.id), loadBankRows(user.id),
    supabase.from("assessments").select("id,skill_id,kind,title,description,time_limit_minutes").eq("is_published", true).order("id"),
    supabase.from("practical_submissions").select("assessment_id,status,created_at").eq("user_id", user.id),
    supabase.from("learning_paths").select("id,skill_id,target_level").eq("user_id", user.id).is("archived_at", null),
  ]);
  const developing = new Map((paths ?? []).map((p) => [p.skill_id, { id: p.id, target: p.target_level }]));
  const { data: rubrics } = await supabase.from("rubric_versions").select("skill_id,descriptors").eq("is_current", true);
  const canDo = new Map((rubrics ?? []).map((r) => [r.skill_id, r.descriptors as Record<string, { can_do?: string }>]));
  type Skill = (typeof domains)[number]["skills"][number];
  const card = (s: Skill, because?: string[]) => {
              const r = results.get(s.id);
              const bankRows = bank.get(s.id) ?? [];
              // The old fixed knowledge test is hidden once the skill has a level test from the question bank.
              const hasLevelTest = bankRows.some((r) => r.blueprint.mode === "standardized");
              const tests = hasLevelTest ? [] : (assessments ?? []).filter((a) => a.skill_id === s.id && a.kind !== "practical");
              const practical = (assessments ?? []).filter((a) => a.skill_id === s.id && a.kind === "practical");
              const sub = subs?.find((x) => practical.some((p) => p.id === x.assessment_id) && x.status === "submitted");
              return (
                <Card key={s.id} title={<Link href={`/assessments/skill/${s.id}`} style={{ color: "inherit", textDecoration: "none" }}>{s.name_th}</Link>} subtitle={because?.length ? `เพราะคุณสนใจ ${because.slice(0, 3).join(", ")}` : s.description_th} action={<SkillLevelBadge level={toLevelState(r)} size="sm" />}>
                  <div className="stack-sm">
                    <BankRowsView rows={bankRows} />
                    {tests.map((t) => (
                      <div key={t.id} className="row" style={{ justifyContent: "space-between" }}>
                        <span className="row sc-body-sm"><Ico icon={Puzzle} size={14} />แบบทดสอบความรู้และการประยุกต์ · {t.time_limit_minutes} นาที</span>
                        <LinkButton href={`/assessments/${t.id}`} size="sm" variant={r ? "outline" : "primary"}>{r ? "ประเมินซ้ำ" : "เริ่ม"}</LinkButton>
                      </div>
                    ))}
                    {practical.map((t) => (
                      <div key={t.id} className="row" style={{ justifyContent: "space-between" }}>
                        <span className="row sc-body-sm"><Ico icon={SquareTerminal} size={14} />งานปฏิบัติ (ผู้ตรวจประเมิน){sub && <span className="sc-badge sc-badge--warning sc-badge--sm">รอตรวจ</span>}</span>
                        <LinkButton href={`/assessments/${t.id}`} size="sm" variant="outline">ดูโจทย์</LinkButton>
                      </div>
                    ))}
                    {!tests.length && !practical.length && !bankRows.length && (
                      <span className="row sc-body-sm sc-muted"><Ico icon={FolderCheck} size={14} />ทักษะนี้ประเมินจากหลักฐานในพอร์ตโฟลิโอ <Link href="/portfolio/evidence">เพิ่มหลักฐาน</Link></span>
                    )}
                    {r && <span className="row sc-body-sm sc-muted"><Ico icon={BookOpenCheck} size={14} />ประเมินล่าสุด {thDate(r.created_at)}</span>}
                    <DevelopChoice skillId={s.id} current={numericLevel(toLevelState(r))} path={developing.get(s.id)}
                      levels={bankRows.filter((x) => x.blueprint.mode === "standardized").map((x) => x.blueprint.proficiency_level)}
                      canDo={canDo.get(s.id)} />
                  </div>
                </Card>
              );
  };
  // Skills linked to the profile's interests come first, so the list follows the profile when it changes.
  const relevance = skillRelevance(profile, domains.flatMap((d) => d.skills));
  // Skills the student chose to develop get their own section and are left out of the others.
  const chosen = domains.flatMap((d) => d.skills).filter((s) => developing.has(s.id));
  const forYou = domains.flatMap((d) => d.skills).filter((s) => relevance.has(s.id) && !developing.has(s.id))
    .sort((a, b) => relevance.get(b.id)!.score - relevance.get(a.id)!.score).slice(0, 6);
  const ordered = [...domains].sort((a, b) => Math.max(0, ...b.skills.map((s) => relevance.get(s.id)?.score ?? 0)) - Math.max(0, ...a.skills.map((s) => relevance.get(s.id)?.score ?? 0)));
  return (
    <Page>
      <PageHeader title="แบบประเมินทักษะ" description="เลือกทักษะ แล้วกดเริ่มทำแบบประเมิน ทำซ้ำได้ ผลเดิมเก็บไว้ในประวัติ กด “เลือกพัฒนาทักษะนี้” เพื่อให้ระบบสร้างเส้นทางการเรียนรู้ ว่าต้องศึกษาอะไรก่อนจึงจะพร้อมทำแบบประเมินระดับถัดไป และติดตามความคืบหน้าได้ กดชื่อทักษะเพื่อดูเนื้อหาที่ออกสอบในแต่ละระดับ" />
      {chosen.length > 0 && (
        <section className="stack" data-reveal data-testid="chosen">
          <h2 className="sc-h3">ทักษะที่เลือกไว้แล้ว <span className="sc-body-sm sc-muted" style={{ fontWeight: 400 }}>({chosen.length})</span></h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))", gap: 16 }} data-stagger>
            {chosen.map((s) => card(s))}
          </div>
        </section>
      )}
      <section className="stack" data-reveal data-testid="for-you">
        <h2 className="sc-h3">แนะนำตามความสนใจของคุณ</h2>
        {forYou.length ? (
          <>
            <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>เลือกจากความสนใจและทักษะที่อยากพัฒนาในโปรไฟล์ เมื่อแก้โปรไฟล์ รายการนี้จะเปลี่ยนตาม <Link href="/profile">แก้ความสนใจ</Link></p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))", gap: 16 }} data-stagger>
              {forYou.map((s) => card(s, relevance.get(s.id)!.because))}
            </div>
          </>
        ) : (
          <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่มีทักษะที่ตรงกับความสนใจในโปรไฟล์ <Link href="/profile">เพิ่มความสนใจหรือทักษะที่อยากพัฒนา</Link> แล้วระบบจะแนะนำแบบประเมินที่เกี่ยวข้องให้</p>
        )}
      </section>
      <h2 className="sc-h3" style={{ marginBottom: -8 }}>ทักษะทั้งหมด</h2>
      {ordered.map((d) => ({ ...d, skills: d.skills.filter((s) => !developing.has(s.id)) })).filter((d) => d.skills.length).map((d) => (
        <section key={d.id} className="stack" data-reveal>
          <h3 className="sc-h4">{d.name_th} <span className="sc-body-sm sc-muted" style={{ fontWeight: 400 }}>{d.name_en}</span></h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))", gap: 16 }} data-stagger>
            {d.skills.map((s) => card(s))}
          </div>
        </section>
      ))}
    </Page>
  );
}
