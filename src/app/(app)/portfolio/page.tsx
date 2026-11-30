import type { Metadata } from "next";
import Link from "next/link";
import { Award, ExternalLink, FileBadge, FolderOpen, Globe, Lock, Medal, Settings, Sparkles, Trophy } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, getMyLatestResults } from "@/lib/data/skills";
import { PORTFOLIO_TABS } from "@/lib/data/portfolio";
import { toLevelState } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { EDU_LABEL, yearLabel } from "@/lib/options";
import { Avatar, Card, LinkButton, LinkTabs, StatCard } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { SkillLevelBadge } from "@/components/ui/skill";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";

export const metadata: Metadata = { title: "Portfolio" };
const METHOD: Record<string, string> = { test: "แบบทดสอบ", practical_review: "งานปฏิบัติจริง (ตรวจโดยผู้ประเมิน)" };

export default async function PortfolioOverview() {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const count = (t: "projects" | "competition_entries" | "achievements" | "certificates" | "skill_evidence") =>
    supabase.from(t).select("id", { count: "exact", head: true }).eq("user_id", user.id);
  const [p, e, a, c, ev, results, catalog, { data: history }] = await Promise.all([
    count("projects"), count("competition_entries"), count("achievements"), count("certificates"), count("skill_evidence"),
    getMyLatestResults(user.id), getCatalog(),
    supabase.from("assessment_results").select("id,skill_id,level,status,method,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(12),
  ]);
  const skillName = new Map(catalog.skills.map((s) => [s.id, s.name_th]));
  const isPublic = profile.portfolio_public && !!profile.public_handle;
  const total = (p.count ?? 0) + (e.count ?? 0) + (a.count ?? 0) + (c.count ?? 0);

  return (
    <Page>
      <PageHeader title="Portfolio" description="รวบรวมผลงาน ประวัติการแข่งขัน ความสำเร็จ ใบประกาศ และหลักฐานทักษะที่ตรวจสอบได้"
        actions={<>
          <LinkButton href="/portfolio/import" variant="outline" icon={Sparkles}>นำเข้าจากไฟล์ด้วย AI</LinkButton>
          {isPublic ? <LinkButton href={`/p/${profile.public_handle}`} variant="outline" icon={ExternalLink} external>ดูหน้าสาธารณะ</LinkButton>
            : <LinkButton href="/settings#privacy" variant="outline" icon={Settings}>ตั้งค่าการแสดงผล</LinkButton>}
        </>} />
      <LinkTabs tabs={PORTFOLIO_TABS} active="overview" />
      {isPublic ? (
        <Alert tone="success" title="พอร์ตโฟลิโอสาธารณะเปิดอยู่">ทุกคนที่มีลิงก์ <Link href={`/p/${profile.public_handle}`}>/p/{profile.public_handle}</Link> เห็นเฉพาะรายการที่คุณตั้งเป็น “แสดงต่อสาธารณะ”{profile.show_skills_public ? " และระดับทักษะที่ประเมินแล้ว" : ""}</Alert>
      ) : (
        <Alert tone="info" title="พอร์ตโฟลิโอเป็นส่วนตัว" action={<LinkButton href="/settings#privacy" size="sm" variant="outline">เปิดหน้าสาธารณะ</LinkButton>}>ตอนนี้มีเพียงคุณที่เห็นข้อมูลนี้</Alert>
      )}
      <div className="grid-3" data-stagger>
        <StatCard label="โครงการ" value={p.count ?? 0} icon={FolderOpen} />
        <StatCard label="การแข่งขัน" value={e.count ?? 0} icon={Trophy} />
        <StatCard label="ความสำเร็จ" value={a.count ?? 0} icon={Medal} />
        <StatCard label="ใบประกาศ" value={c.count ?? 0} icon={FileBadge} />
        <StatCard label="หลักฐานทักษะ" value={ev.count ?? 0} icon={Award} />
        <StatCard label="ทักษะที่ประเมินแล้ว" value={results.size} icon={isPublic ? Globe : Lock} />
      </div>
      <TwoCol>
        <Card title="ประวัติการประเมิน" subtitle="บันทึกถาวร แก้ไขย้อนหลังไม่ได้" action={<LinkButton href="/growth" size="sm" variant="ghost">ดูการเติบโต</LinkButton>}>
          {!history?.length ? <EmptyState title="ยังไม่มีผลประเมิน" description="ผลประเมินจะถูกบันทึกเป็นหลักฐานในพอร์ตโฟลิโอโดยอัตโนมัติ" primary={<LinkButton href="/assessments" size="sm">ทำแบบประเมิน</LinkButton>} /> : (
            <div>
              {history.map((h) => (
                <div key={h.id} className="list-row">
                  <div className="stack-sm" style={{ gap: 2 }}><strong className="sc-body-sm">{skillName.get(h.skill_id)}</strong><span className="sc-body-sm sc-muted">{METHOD[h.method] ?? h.method} · {thDate(h.created_at)}</span></div>
                  <SkillLevelBadge level={toLevelState(h)} size="sm" />
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title="โปรไฟล์ที่แสดง">
          <div className="person-row">
            <Avatar name={profile.full_name} size={48} />
            <div>
              <strong>{profile.full_name}</strong>
              <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>{[profile.education_level && EDU_LABEL[profile.education_level], yearLabel(profile.education_level, profile.academic_year), profile.institution].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          {profile.bio && <p className="sc-body-sm" style={{ whiteSpace: "pre-wrap" }}>{profile.bio}</p>}
          <LinkButton href="/profile" size="sm" variant="outline" style={{ marginTop: 12 }}>แก้ไขโปรไฟล์</LinkButton>
        </Card>
      </TwoCol>
      {total === 0 && (
        <Card><EmptyState icon={FolderOpen} title="เริ่มสร้างพอร์ตโฟลิโอ" description="มีไฟล์พอร์ตโฟลิโออยู่แล้ว ให้ AI ช่วยกรอกจากไฟล์ได้ หรือเพิ่มโครงการและประวัติการแข่งขันเองทีละรายการ"
          primary={<LinkButton href="/portfolio/import" size="sm" icon={Sparkles}>นำเข้าจากไฟล์ด้วย AI</LinkButton>} secondary={<LinkButton href="/portfolio/projects" size="sm" variant="outline">เพิ่มโครงการเอง</LinkButton>} /></Card>
      )}
    </Page>
  );
}
