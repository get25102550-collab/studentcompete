import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpenCheck, ClipboardCheck, ExternalLink, FileCheck, Info, Target } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getMySelfLevels } from "@/lib/data/skills";
import { evidenceTypeFor, levelName, toLevelState, type LevelState } from "@/lib/domain/levels";
import { resultExplanationSchema } from "@/lib/ai/schemas";
import { aiConfigured } from "@/lib/ai/gemini";
import { estimateLevel } from "@/lib/ai/features";
import { thDate } from "@/lib/format";
import { Card, Ico, LinkButton } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { ActionForm, FormMessage, Select, SubmitButton } from "@/components/ui/forms";
import { EstimatedLevelBadge, EvidenceTypeTag, SkillLevelBadge, SkillLevelIndicator } from "@/components/ui/skill";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { AiButton } from "@/components/ai/ai-button";
import { AiBadge, AiDisclaimer } from "@/components/ai/ai-notice";
import { hasLevelTest } from "@/lib/question-bank/assessment-service";
import { createLearningPath, explainLatest, setSelfLevel } from "../actions";

export const metadata: Metadata = { title: "รายงานทักษะ" };

export default async function SkillReport({ params, searchParams }: { params: Promise<{ skillId: string }>; searchParams: Promise<{ result?: string }> }) {
  const { skillId } = await params;
  const sp = await searchParams;
  const { user, profile } = await requireOnboardedUser();
  const { byId, domains } = await getCatalog();
  const skill = byId.get(Number(skillId));
  if (!skill) notFound();
  const supabase = await createClient();
  const [{ data: history }, { data: evidence }, self, { data: rubric }, { data: resources }, { data: assessments }] = await Promise.all([
    supabase.from("assessment_results").select("id,level,status,method,created_at,knowledge_pct,application_pct,rationale,rubric_version_id,rubric_versions(version,descriptors)").eq("user_id", user.id).eq("skill_id", skill.id).order("created_at", { ascending: false }),
    supabase.from("skill_evidence").select("id,title,kind,url,created_at").eq("user_id", user.id).eq("skill_id", skill.id).order("created_at", { ascending: false }),
    getMySelfLevels(user.id),
    supabase.from("rubric_versions").select("version,descriptors").eq("skill_id", skill.id).eq("is_current", true).single(),
    supabase.from("learning_resources").select("id,title,provider,url,level_from,level_to").eq("skill_id", skill.id).order("level_from"),
    supabase.from("assessments").select("id,kind").eq("skill_id", skill.id).eq("is_published", true),
  ]);
  const latest = history?.[0];
  const level: LevelState = toLevelState(latest ?? null);
  const n = typeof level === "number" ? level : 0;
  // Use the rubric version the result was scored against (history stays correct after rubric updates).
  const usedRubric = (latest?.rubric_versions as unknown as { version: string; descriptors: Record<string, { can_do: string }> } | null) ?? (rubric as { version: string; descriptors: Record<string, { can_do: string }> } | null);
  const desc = usedRubric?.descriptors ?? {};
  const type = evidenceTypeFor({ assessed: !!latest, evidenceCount: evidence?.length ?? 0, selfReported: self.has(skill.id) });
  const domain = domains.find((d) => d.id === skill.domain_id);
  const { data: ai } = latest ? await supabase.from("ai_insights").select("output").eq("user_id", user.id).eq("kind", "result_explanation").eq("subject_id", latest.id).maybeSingle() : { data: null };
  const aiParsed = ai ? resultExplanationSchema.safeParse(ai.output) : null;
  const nextResources = (resources ?? []).filter((r) => r.level_to > n).slice(0, 3);
  // A level test from the question bank replaces the old fixed knowledge test.
  const levelTest = await hasLevelTest(skill.id);
  const test = levelTest ? null : assessments?.find((a) => a.kind !== "practical");
  const practical = assessments?.find((a) => a.kind === "practical");

  return (
    <Page>
      <PageHeader eyebrow={domain?.name_th} title={skill.name_th} description={skill.description_th}
        meta={<div className="row" style={{ marginTop: 4 }}><SkillLevelBadge level={level} />{type && <EvidenceTypeTag type={type} />}</div>}
        actions={<>{levelTest && <LinkButton href="/assessments" variant={latest ? "outline" : "primary"} icon={ClipboardCheck}>{latest ? "ประเมินซ้ำ" : "ทำแบบประเมิน"}</LinkButton>}{test && <LinkButton href={`/assessments/${test.id}`} variant={latest ? "outline" : "primary"} icon={ClipboardCheck}>{latest ? "ประเมินซ้ำ" : "ทำแบบประเมิน"}</LinkButton>}</>} />
      {sp.result && latest?.id === sp.result && <Alert tone="success" title={`ผลการประเมิน: ${levelName(level)}`}>บันทึกผลแล้ว ผลการประเมินครั้งก่อน (ถ้ามี) ยังอยู่ในประวัติด้านล่าง</Alert>}

      <TwoCol>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          <Card title="ระดับปัจจุบัน" subtitle={latest ? `ประเมินเมื่อ ${thDate(latest.created_at)} · เกณฑ์ v${usedRubric?.version}` : "ยังไม่ได้ประเมิน"}>
            <SkillLevelIndicator level={level} showLabels label={skill.name_th} target={n < 4 ? n + 1 : undefined} />
            {n > 0 ? (
              <blockquote style={{ margin: 0, padding: "16px 20px", background: "var(--color-background)", border: "1px solid var(--color-border)", borderRadius: 8 }}>
                <span className="sc-overline">สิ่งที่คุณทำได้ตอนนี้</span>
                <p style={{ margin: "6px 0 0" }}>{desc[String(n)]?.can_do}</p>
              </blockquote>
            ) : !latest && evidence?.length && aiConfigured() ? (
              <Suspense fallback={<div className="estimate-box" aria-busy="true"><span className="sc-overline">ระดับคาดการณ์</span><p className="sc-body-sm" style={{ margin: 0 }}>AI กำลังวิเคราะห์หลักฐานใน portfolio…</p></div>}>
                <LevelEstimateBox userId={user.id} skillId={skill.id} skillName={skill.name_th} descriptors={rubric?.descriptors ?? null} educationLevel={profile.education_level} hasLevelTest={levelTest || !!test} />
              </Suspense>
            ) : (
              <p className="sc-secondary" style={{ margin: 0 }}>{evidence?.length ? "ยังไม่ได้ประเมิน ทำแบบประเมินเพื่อให้ระบบระบุระดับ" : "ยังไม่มีหลักฐานเพียงพอที่จะระบุระดับ ระบบไม่เดาระดับให้"}</p>
            )}
            {n < 4 && (
              <div className="stack-sm">
                <span className="sc-overline">สิ่งที่ยังขาดเพื่อไประดับ {n + 1} ({levelName((n + 1) as 1)})</span>
                <p style={{ margin: 0 }}>{desc[String(n + 1)]?.can_do}</p>
                {n + 1 === 4 && <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ระดับ 4 ต้องมีงานปฏิบัติที่ผ่านการตรวจตามเกณฑ์ {practical ? <Link href={`/assessments/${practical.id}`}>ดูงานปฏิบัติ</Link> : "(ทักษะนี้ยังไม่มีงานปฏิบัติ ใช้หลักฐานจากพอร์ตโฟลิโอ)"}</p>}
              </div>
            )}
            {latest && <div className="row sc-body-sm sc-secondary" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}><Ico icon={Info} size={14} /><span><strong>วิธีที่ได้ระดับนี้: </strong>{latest.rationale}</span></div>}
          </Card>

          {latest && (
            <Card title={<span className="row">คำอธิบายผล <AiBadge /></span>}>
              {aiParsed?.success ? (
                <div className="stack">
                  <div><span className="sc-overline">ทำอะไรได้</span><p style={{ margin: "4px 0 0" }}>{aiParsed.data.what_you_can_do}</p></div>
                  <div><span className="sc-overline">ยังขาดอะไร</span><p style={{ margin: "4px 0 0" }}>{aiParsed.data.what_is_missing}</p></div>
                  <div><span className="sc-overline">ทำอะไรต่อ</span><ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{aiParsed.data.next_steps.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
                  <AiDisclaimer />
                </div>
              ) : aiConfigured() ? (
                <AiButton action={explainLatest.bind(null, skill.id)}>ให้ AI อธิบายผลนี้</AiButton>
              ) : (
                <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>AI ยังไม่ได้ตั้งค่า คำอธิบายด้านบนมาจากเกณฑ์ที่โปร่งใสของระบบ</p>
              )}
            </Card>
          )}

          <Card title="หลักฐานที่ใช้" subtitle="ผลประเมินและผลงานที่เชื่อมกับทักษะนี้">
            <ul className="list-reset divided">
              {(history ?? []).map((h) => (
                <li key={h.id} className="row" style={{ padding: "10px 0", justifyContent: "space-between" }}>
                  <span className="row"><Ico icon={h.method === "test" ? BookOpenCheck : ClipboardCheck} size={16} />{h.method === "test" ? `แบบทดสอบ · ความรู้ ${h.knowledge_pct ?? "-"}% · ประยุกต์ ${h.application_pct ?? "-"}%` : "งานปฏิบัติที่ผ่านการตรวจ"} <span className="sc-muted sc-body-sm">{thDate(h.created_at)}</span></span>
                  <SkillLevelBadge level={toLevelState(h)} size="sm" />
                </li>
              ))}
              {(evidence ?? []).map((e) => (
                <li key={e.id} className="row" style={{ padding: "10px 0", justifyContent: "space-between" }}>
                  <span className="row"><Ico icon={FileCheck} size={16} />{e.title}<span className="sc-muted sc-body-sm">{thDate(e.created_at)}</span></span>
                  {e.url && <a href={e.url} target="_blank" rel="noopener noreferrer" className="row sc-body-sm">เปิด<Ico icon={ExternalLink} size={12} /></a>}
                </li>
              ))}
              {!history?.length && !evidence?.length && <li className="sc-body-sm sc-muted" style={{ padding: "8px 0" }}>ยังไม่มีหลักฐาน</li>}
            </ul>
            <div className="row"><LinkButton href="/portfolio/evidence" variant="outline" size="sm">เพิ่มหลักฐาน</LinkButton></div>
          </Card>
        </div>

        <div className="stack">
          <Card title="ขั้นตอนถัดไป">
            <ul className="list-reset stack-sm">
              {nextResources.map((r) => (
                <li key={r.id}><a href={r.url} target="_blank" rel="noopener noreferrer" className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}><Ico icon={ExternalLink} size={14} /><span>{r.title}<br /><span className="sc-body-sm sc-muted">{r.provider} · ระดับ {Math.max(1, r.level_from)}–{r.level_to}</span></span></a></li>
              ))}
              {!nextResources.length && <li className="sc-body-sm sc-muted">ยังไม่มีแหล่งเรียนรู้ที่คัดไว้สำหรับระดับนี้</li>}
            </ul>
            {n < 4 && (
              <form action={createLearningPath} className="stack-sm">
                <input type="hidden" name="skill_id" value={skill.id} />
                <input type="hidden" name="target_level" value={n + 1} />
                <button type="submit" className="sc-btn sc-btn--primary sc-btn--sm"><Ico icon={Target} size={16} />สร้างเส้นทางสู่ระดับ {n + 1}<Ico icon={ArrowRight} size={16} /></button>
              </form>
            )}
          </Card>
          <Card title="ระดับที่ประเมินตนเอง" subtitle="แสดงแยกจากผลการประเมิน ไม่มีผลต่อระดับที่ระบบให้">
            <ActionForm action={setSelfLevel} className="stack-sm">
              <input type="hidden" name="skill_id" value={skill.id} />
              <Select name="self_level" aria-label="ระดับที่ประเมินตนเอง" defaultValue={self.get(skill.id) ?? 0}
                options={[{ value: 0, label: "ไม่ระบุ" }, ...[1, 2, 3, 4].map((l) => ({ value: l, label: `ระดับ ${l} · ${levelName(l as 1)}` }))]} />
              <FormMessage />
              <SubmitButton variant="outline" size="sm">บันทึก</SubmitButton>
            </ActionForm>
          </Card>
          <Alert tone="info">ระดับประเมินตามเกณฑ์สมรรถนะของ StudentCompete ใช้อธิบายความสามารถปัจจุบัน และไม่ใช่การรับรองอย่างเป็นทางการจากสถาบันภายนอก</Alert>
        </div>
      </TwoCol>
    </Page>
  );
}

/**
 * Level estimated by AI from the student's portfolio evidence. Shown only before
 * any assessment, in a different colour, and labelled as an estimate that an
 * assessment must confirm. It is never saved as a result.
 */
async function LevelEstimateBox({ userId, skillId, skillName, descriptors, educationLevel, hasLevelTest }: {
  userId: string; skillId: number; skillName: string; descriptors: unknown; educationLevel: string | null; hasLevelTest: boolean;
}) {
  const supabase = await createClient();
  const { data: ev } = await supabase.from("skill_evidence")
    .select("kind,title,description,url,projects(title,description,role),certificates(title,issuer),competition_entries(competition_name,result,team_name)")
    .eq("user_id", userId).eq("skill_id", skillId).order("created_at").limit(20);
  const res = await estimateLevel(userId, skillId, { skill: skillName, rubric_descriptors: descriptors, education_level: educationLevel, evidence: ev ?? [] });
  if (!res.ok) return <div className="estimate-box"><span className="sc-overline">ระดับคาดการณ์</span><p className="sc-body-sm" style={{ margin: 0 }}>AI ประเมินระดับคาดการณ์ไม่สำเร็จตอนนี้ ลองเปิดหน้านี้ใหม่ภายหลัง</p></div>;
  const e = res.data;
  const CONF = { low: "หลักฐานยังน้อย", medium: "หลักฐานพอใช้", high: "หลักฐานชัดเจน" } as const;
  return (
    <div className="estimate-box">
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <span className="sc-overline">ระดับคาดการณ์จากหลักฐาน <AiBadge>AI ประมาณการ</AiBadge></span>
        {e.estimated_level > 0 && <span className="sc-body-sm" style={{ color: "var(--color-info-text)" }}>{CONF[e.confidence]}</span>}
      </div>
      {e.estimated_level > 0 ? (
        <>
          <div><EstimatedLevelBadge level={e.estimated_level as 1 | 2 | 3} /></div>
          <SkillLevelIndicator level={e.estimated_level as 1 | 2 | 3} estimated label={skillName} />
        </>
      ) : <p className="sc-body-sm" style={{ margin: 0, fontWeight: 600 }}>หลักฐานยังไม่พอให้ประมาณระดับ</p>}
      <p className="sc-body-sm" style={{ margin: 0 }}>{e.reasoning}</p>
      <p className="sc-body-sm" style={{ margin: 0 }}><strong>เพื่อยืนยันระดับ: </strong>{e.to_confirm}</p>
      <p className="sc-body-sm" style={{ margin: 0, color: "var(--color-info-text)" }}>นี่เป็นการคาดการณ์ ยังไม่ใช่ระดับจริง ต้องทำแบบประเมิน{hasLevelTest ? " " : "หรือส่งงานปฏิบัติ "}เพื่อยืนยันระดับ และไม่ใช้ในการจับคู่การแข่งขันหรือทีม</p>
      {hasLevelTest && <div><LinkButton href="/assessments" size="sm" icon={ClipboardCheck}>ทำแบบประเมินเพื่อยืนยัน</LinkButton></div>}
    </div>
  );
}
