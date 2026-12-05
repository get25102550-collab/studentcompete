import { ReferralBadge } from "@/components/referral/referral-badge";
import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { Award, Download, ExternalLink, FileBadge, FolderOpen, Medal, Trophy } from "@/components/ui/icons";
import { LEVELS, toLevelState, type LevelState } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { EDU_LABEL, yearLabel } from "@/lib/options";
import { Avatar, Card, Ico, Tag, Wordmark } from "@/components/ui/core";
import { EstimatedLevelBadge, SkillLevelBadge } from "@/components/ui/skill";
import type { Database } from "@/lib/database.types";

type Edu = Database["public"]["Enums"]["education_level"];
export type PublicPortfolioData = {
  p: { full_name: string | null; full_name_en?: string | null; education_level: Edu | null; academic_year: number | null; faculty: string | null; institution: string | null; bio: string | null };
  projects: { id: string; title: string; description: string | null; role: string | null; url: string | null; image_path: string | null; started_on: string | null; ended_on: string | null }[];
  entries: { id: string; competition_name: string; entered_on: string | null; team_name: string | null; result: string | null }[];
  achievements: { id: string; title: string; issuer: string | null; awarded_on: string | null; description: string | null }[];
  certs: { id: string; title: string; issuer: string; issued_on: string | null; credential_url: string | null; file_path: string | null }[];
  evidence: { id: string; skill_id: number; title: string; url: string | null; project_id: string | null }[];
  levels: { skill_id: number | null; level: number | null; status: string | null; method: string | null }[];
  /** Levels the AI estimated from portfolio evidence, for skills without an assessment. */
  estimates?: { skill_id: number | null; level: number | null; confidence: string | null }[];
  /** Current rubric can-do descriptors per skill, keyed by level ("1".."4"). */
  canDo?: Record<number, Record<string, { can_do?: string }>>;
  avatarUrl?: string | null;
  skillNames: Record<number, string>;
  urls: Record<string, string>;
  badges?: string[];
};

/** The public portfolio page body (shared by /p/[handle]). Data must already be filtered to public items. */
export function PublicPortfolioView({ badges = [], p, projects, entries, achievements, certs, evidence, levels, estimates = [], canDo = {}, avatarUrl, skillNames, urls: urlRec }: PublicPortfolioData) {
  const urls = new Map(Object.entries(urlRec));
  const name = new Map(Object.entries(skillNames).map(([k, v]) => [Number(k), v]));
  const assessed = levels.filter((l) => l.skill_id != null);
  const assessedIds = new Set(assessed.map((l) => l.skill_id));
  const estimated = estimates.filter((e): e is { skill_id: number; level: 1 | 2 | 3 | 4; confidence: string | null } =>
    e.skill_id != null && !assessedIds.has(e.skill_id) && typeof e.level === "number" && e.level >= 1 && e.level <= 4);
  /** What a student at this level of this skill can do: the skill's rubric, else the general level description. */
  const canDoFor = (skillId: number, level: LevelState) =>
    typeof level === "number" ? canDo[skillId]?.[String(level)]?.can_do ?? LEVELS[level - 1].short : "หลักฐานยังไม่พอให้ระบุระดับของทักษะนี้";
  const empty = !projects.length && !entries.length && !achievements.length && !certs.length && !assessed.length && !estimated.length;
  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <header className="sc-topnav"><Link href="/" aria-label="StudentCompete หน้าแรก"><Wordmark size={18} /></Link>
        <span className="sc-topnav__actions"><LanguageSwitch compact /><Link href="/signup" className="sc-btn sc-btn--outline sc-btn--sm" style={{ textDecoration: "none" }}>สร้างพอร์ตโฟลิโอของคุณ</Link></span></header>
      <main style={{ maxWidth: 960, margin: "0 auto", padding: "32px 16px 64px" }} className="stack pub-portfolio">
        <section className="sc-card pub-head" data-reveal>
          <Avatar name={p.full_name} src={avatarUrl} size={72} />
          <div className="stack-sm" style={{ gap: 4, minWidth: 0, flex: "1 1 220px" }}>
            <h1 className="sc-h2" style={{ margin: 0 }}>{p.full_name}</h1>
            {p.full_name_en && <p className="sc-body sc-secondary" style={{ margin: 0 }} data-no-translate>{p.full_name_en}</p>}
            {badges.includes("referral") && <ReferralBadge size="sm" />}
            <p className="sc-secondary" style={{ margin: 0 }}>{[p.education_level && EDU_LABEL[p.education_level], yearLabel(p.education_level, p.academic_year), p.faculty, p.institution].filter(Boolean).join(" · ")}</p>
            {p.bio && <p data-no-translate className="sc-body" style={{ margin: "8px 0 0", whiteSpace: "pre-wrap" }}>{p.bio}</p>}
          </div>
        </section>
        {empty && <Card><p className="sc-secondary" style={{ margin: 0 }}>ยังไม่มีรายการที่เปิดเผยต่อสาธารณะ</p></Card>}
        {!!assessed.length && (
          <Card title="ทักษะที่ประเมินแล้ว" subtitle="ประเมินผ่านแบบทดสอบหรืองานปฏิบัติจริงบน StudentCompete">
            <div className="pub-grid pub-grid--skills" data-stagger>
              {assessed.map((l) => {
                const level = toLevelState({ status: l.status ?? "", level: l.level });
                return (
                  <div key={l.skill_id} className="pub-skill">
                    <div className="pub-skill__head"><span>{name.get(l.skill_id!)}</span><SkillLevelBadge level={level} size="sm" /></div>
                    <p className="pub-skill__can sc-body-sm">{canDoFor(l.skill_id!, level)}</p>
                  </div>
                );
              })}
            </div>
          </Card>
        )}
        {!!estimated.length && (
          <Card title="ระดับคาดการณ์จากหลักฐาน" subtitle="AI ประมาณจากผลงานและหลักฐานในพอร์ตโฟลิโอ ยังไม่ได้ยืนยันด้วยการประเมิน">
            <div className="pub-grid pub-grid--skills" data-stagger>
              {estimated.map((e) => (
                <div key={e.skill_id} className="pub-skill">
                  <div className="pub-skill__head"><span>{name.get(e.skill_id)}</span><EstimatedLevelBadge level={e.level} size="sm" /></div>
                  <p className="pub-skill__can sc-body-sm">{canDoFor(e.skill_id, e.level)}</p>
                </div>
              ))}
            </div>
          </Card>
        )}
        {!!projects?.length && (
          <section className="stack" data-reveal>
            <h2 className="sc-h3" style={{ display: "flex", gap: 8, alignItems: "center", margin: 0 }}><Ico icon={FolderOpen} size={20} />โครงงาน</h2>
            <div className="pub-grid" data-stagger>
              {projects.map((x) => (
                <Card key={x.id} as="article" title={x.title} subtitle={[x.role, x.started_on && thDate(x.started_on)].filter(Boolean).join(" · ") || undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {x.image_path && urls.get(x.image_path) && <img src={urls.get(x.image_path)} alt={`ภาพประกอบโครงงาน ${x.title}`} className="thumb" loading="lazy" />}
                  {x.description && <p data-no-translate className="sc-body-sm" style={{ whiteSpace: "pre-wrap" }}>{x.description}</p>}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{(evidence ?? []).filter((e) => e.project_id === x.id).map((e) => <Tag key={e.id}>{name.get(e.skill_id)}</Tag>)}</div>
                  {x.url && <a href={x.url} target="_blank" rel="noopener noreferrer nofollow" className="sc-body-sm pub-link"><ExternalLink size={14} aria-hidden />ดูผลงาน</a>}
                </Card>
              ))}
            </div>
          </section>
        )}
        <div className="pub-grid">
          {!!entries?.length && (
            <Card title={<span className="pub-title"><Ico icon={Trophy} size={18} />แข่งขัน</span>}>
              {entries.map((x) => <div key={x.id} className="list-row"><div className="stack-sm pub-row-text" style={{ gap: 2 }}><strong className="sc-body-sm">{x.competition_name}</strong><span className="sc-body-sm sc-muted">{[x.entered_on && thDate(x.entered_on), x.team_name && `ทีม ${x.team_name}`, x.result].filter(Boolean).join(" · ")}</span></div></div>)}
            </Card>
          )}
          {!!achievements?.length && (
            <Card title={<span className="pub-title"><Ico icon={Medal} size={18} />สอบแข่งขัน</span>}>
              {achievements.map((x) => <div key={x.id} className="list-row"><div className="stack-sm pub-row-text" style={{ gap: 2 }}><strong className="sc-body-sm">{x.title}</strong><span className="sc-body-sm sc-muted">{[x.issuer, x.awarded_on && thDate(x.awarded_on)].filter(Boolean).join(" · ")}</span></div></div>)}
            </Card>
          )}
          {!!certs?.length && (
            <Card title={<span className="pub-title"><Ico icon={FileBadge} size={18} />ใบประกาศ</span>}>
              {certs.map((x) => (
                <div key={x.id} className="list-row"><div className="stack-sm pub-row-text" style={{ gap: 2 }}><strong className="sc-body-sm">{x.title}</strong><span className="sc-body-sm sc-muted">{[x.issuer, x.issued_on && thDate(x.issued_on)].filter(Boolean).join(" · ")}</span></div>
                  <span className="inline-form sc-body-sm pub-links">
                    {x.file_path && urls.get(x.file_path) && <a href={urls.get(x.file_path)} target="_blank" rel="noopener noreferrer"><Download size={14} aria-hidden />ไฟล์</a>}
                    {x.credential_url && <a href={x.credential_url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={14} aria-hidden />ตรวจสอบ</a>}
                  </span></div>
              ))}
            </Card>
          )}
          {!!evidence?.filter((e) => e.url).length && (
            <Card title={<span className="pub-title"><Ico icon={Award} size={18} />หลักฐานพิสูจน์ทักษะ</span>}>
              {evidence.filter((e) => e.url).map((e) => <div key={e.id} className="list-row"><span className="sc-body-sm pub-row-text">{name.get(e.skill_id)} · {e.title}</span><a className="sc-body-sm pub-link" href={e.url!} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={14} aria-hidden />เปิด</a></div>)}
            </Card>
          )}
        </div>
        <p className="sc-body-sm sc-muted" style={{ textAlign: "center" }}>หน้านี้แสดงเฉพาะข้อมูลที่เจ้าของเลือกเปิดเผย · <Link href="/">StudentCompete</Link></p>
      </main>
    </div>
  );
}
