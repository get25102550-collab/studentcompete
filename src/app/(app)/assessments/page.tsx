import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, FolderCheck, Puzzle, SquareTerminal } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getMyLatestResults } from "@/lib/data/skills";
import { toLevelState } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { Card, Ico, LinkButton } from "@/components/ui/core";
import { SkillLevelBadge } from "@/components/ui/skill";
import { Page, PageHeader } from "@/components/ui/page";
import { BankRowsView, loadBankRows } from "./bank-section";

export const metadata: Metadata = { title: "แบบประเมินทักษะ" };

export default async function AssessmentsPage() {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ domains }, results, bank, { data: assessments }, { data: subs }] = await Promise.all([
    getCatalog(), getMyLatestResults(user.id), loadBankRows(user.id),
    supabase.from("assessments").select("id,skill_id,kind,title,description,time_limit_minutes").eq("is_published", true).order("id"),
    supabase.from("practical_submissions").select("assessment_id,status,created_at").eq("user_id", user.id),
  ]);
  return (
    <Page>
      <PageHeader title="แบบประเมินทักษะ" description="เลือกทักษะ แล้วกดเริ่มทำแบบประเมิน ทำซ้ำได้ ผลเดิมเก็บไว้ในประวัติการเติบโต" />
      {domains.map((d) => (
        <section key={d.id} className="stack" data-reveal>
          <h2 className="sc-h3">{d.name_th} <span className="sc-body-sm sc-muted" style={{ fontWeight: 400 }}>{d.name_en}</span></h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))", gap: 16 }} data-stagger>
            {d.skills.map((s) => {
              const r = results.get(s.id);
              const bankRows = bank.get(s.id) ?? [];
              // The old fixed knowledge test is hidden once the skill has a level test from the question bank.
              const hasLevelTest = bankRows.some((r) => r.blueprint.mode === "standardized");
              const tests = hasLevelTest ? [] : (assessments ?? []).filter((a) => a.skill_id === s.id && a.kind !== "practical");
              const practical = (assessments ?? []).filter((a) => a.skill_id === s.id && a.kind === "practical");
              const sub = subs?.find((x) => practical.some((p) => p.id === x.assessment_id) && x.status === "submitted");
              return (
                <Card key={s.id} title={<Link href={`/skills/${s.id}`} style={{ color: "inherit", textDecoration: "none" }}>{s.name_th}</Link>} subtitle={s.description_th} action={<SkillLevelBadge level={toLevelState(r)} size="sm" />}>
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
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </Page>
  );
}
