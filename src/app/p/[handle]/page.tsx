import type { Metadata } from "next";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Award, Download, ExternalLink, FileBadge, FolderOpen, Medal, Trophy } from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/server";
import { signPublic } from "@/lib/data/portfolio";
import { toLevelState } from "@/lib/domain/levels";
import { thDate } from "@/lib/format";
import { EDU_LABEL, yearLabel } from "@/lib/options";
import { Avatar, Card, Ico, Tag, Wordmark } from "@/components/ui/core";
import { SkillLevelBadge } from "@/components/ui/skill";

type Params = { params: Promise<{ handle: string }> };
const valid = (h: string) => /^[a-z0-9][a-z0-9-]{2,30}$/.test(h);

async function load(handle: string) {
  if (!valid(handle)) return null;
  const supabase = await createClient();
  const { data: p } = await supabase.from("public_portfolios").select("*").eq("public_handle", handle).maybeSingle();
  if (!p?.id) return null;
  return { supabase, p };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { handle } = await params;
  const r = await load(handle);
  // Student portfolios are shared by link; keep them out of search engines.
  return { title: r ? `${r.p.full_name} · Portfolio` : "ไม่พบ portfolio", robots: { index: false, follow: false } };
}

export default async function PublicPortfolio({ params }: Params) {
  const { handle } = await params;
  const r = await load(handle);
  if (!r) notFound();
  const { supabase, p } = r;
  const uid = p.id!;
  // RLS returns only items marked public on a public portfolio.
  const [{ data: projects }, { data: entries }, { data: achievements }, { data: certs }, { data: evidence }, { data: skills }, { data: levels }] = await Promise.all([
    supabase.from("projects").select("id,title,description,role,url,image_path,started_on,ended_on").eq("user_id", uid).order("started_on", { ascending: false, nullsFirst: false }),
    supabase.from("competition_entries").select("id,competition_name,entered_on,team_name,result").eq("user_id", uid).order("entered_on", { ascending: false, nullsFirst: false }),
    supabase.from("achievements").select("id,title,issuer,awarded_on,description").eq("user_id", uid).order("awarded_on", { ascending: false, nullsFirst: false }),
    supabase.from("certificates").select("id,title,issuer,issued_on,credential_url,file_path").eq("user_id", uid).order("issued_on", { ascending: false, nullsFirst: false }),
    supabase.from("skill_evidence").select("id,skill_id,title,url,project_id").eq("user_id", uid),
    supabase.from("skills").select("id,name_th"),
    p.show_skills_public ? supabase.from("public_skill_levels").select("skill_id,level,status,method").eq("user_id", uid) : Promise.resolve({ data: [] as { skill_id: number | null; level: number | null; status: string | null; method: string | null }[] }),
  ]);
  // The database only accepts a portfolio file inside the owner's folder; check again before signing.
  const fullFile = p.portfolio_file_path && p.portfolio_file_path.startsWith(`${uid}/`) ? p.portfolio_file_path : null;
  const urls = await signPublic([...(projects ?? []).map((x) => x.image_path), ...(certs ?? []).map((x) => x.file_path), fullFile]);
  const fullFileUrl = fullFile ? urls.get(fullFile) : undefined;
  const fullLink = p.portfolio_url && /^https:\/\//i.test(p.portfolio_url) ? p.portfolio_url : null;
  const name = new Map((skills ?? []).map((s) => [s.id, s.name_th]));
  const empty = !fullFileUrl && !fullLink && !projects?.length && !entries?.length && !achievements?.length && !certs?.length && !levels?.length;

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <header className="sc-topnav"><Link href="/" aria-label="StudentCompete หน้าแรก"><Wordmark size={18} /></Link>
        <span className="sc-topnav__actions"><LanguageSwitch compact /><Link href="/signup" className="sc-btn sc-btn--outline sc-btn--sm" style={{ textDecoration: "none" }}>สร้าง portfolio ของคุณ</Link></span></header>
      <main style={{ maxWidth: 960, margin: "0 auto", padding: "32px 16px 64px" }} className="stack">
        <section className="sc-card" data-reveal style={{ flexDirection: "row", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
          <Avatar name={p.full_name} size={72} />
          <div className="stack-sm" style={{ gap: 4, minWidth: 0, flex: 1 }}>
            <h1 className="sc-h2" style={{ margin: 0 }}>{p.full_name}</h1>
            <p className="sc-secondary" style={{ margin: 0 }}>{[p.education_level && EDU_LABEL[p.education_level], yearLabel(p.education_level, p.academic_year), p.faculty, p.institution].filter(Boolean).join(" · ")}</p>
            {p.bio && <p className="sc-body" style={{ margin: "8px 0 0", whiteSpace: "pre-wrap" }}>{p.bio}</p>}
          </div>
        </section>
        {(fullFileUrl || fullLink) && (
          <Card title={<span style={{ display: "inline-flex", gap: 8 }}><Ico icon={FileBadge} size={18} />Portfolio ฉบับเต็ม</span>}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {fullFileUrl && <a href={fullFileUrl} target="_blank" rel="noopener noreferrer" className="sc-btn sc-btn--primary sc-btn--sm" style={{ textDecoration: "none" }}><Download size={16} aria-hidden /> เปิดไฟล์ PDF</a>}
              {fullLink && <a href={fullLink} target="_blank" rel="noopener noreferrer nofollow" className="sc-btn sc-btn--outline sc-btn--sm" style={{ textDecoration: "none" }}><ExternalLink size={16} aria-hidden /> เปิดลิงก์ portfolio</a>}
            </div>
          </Card>
        )}
        {empty && <Card><p className="sc-secondary" style={{ margin: 0 }}>ยังไม่มีรายการที่เปิดเผยต่อสาธารณะ</p></Card>}
        {!!levels?.length && (
          <Card title="ทักษะที่ประเมินแล้ว" subtitle="ประเมินผ่านแบบทดสอบหรืองานปฏิบัติจริงบน StudentCompete">
            <div className="grid-2" data-stagger>
              {levels.filter((l) => l.skill_id != null).map((l) => (
                <div key={l.skill_id} className="list-row" style={{ borderTop: 0, padding: "6px 0" }}>
                  <span>{name.get(l.skill_id!)}</span><SkillLevelBadge level={toLevelState({ status: l.status ?? "", level: l.level })} size="sm" />
                </div>
              ))}
            </div>
          </Card>
        )}
        {!!projects?.length && (
          <section className="stack" data-reveal>
            <h2 className="sc-h3" style={{ display: "flex", gap: 8, alignItems: "center", margin: 0 }}><Ico icon={FolderOpen} size={20} />โครงการ</h2>
            <div className="grid-2" data-stagger>
              {projects.map((x) => (
                <Card key={x.id} as="article" title={x.title} subtitle={[x.role, x.started_on && thDate(x.started_on)].filter(Boolean).join(" · ") || undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {x.image_path && urls.get(x.image_path) && <img src={urls.get(x.image_path)} alt={`ภาพประกอบโครงการ ${x.title}`} className="thumb" loading="lazy" />}
                  {x.description && <p className="sc-body-sm" style={{ whiteSpace: "pre-wrap" }}>{x.description}</p>}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{(evidence ?? []).filter((e) => e.project_id === x.id).map((e) => <Tag key={e.id}>{name.get(e.skill_id)}</Tag>)}</div>
                  {x.url && <a href={x.url} target="_blank" rel="noopener noreferrer nofollow" className="sc-body-sm"><ExternalLink size={14} aria-hidden /> ดูผลงาน</a>}
                </Card>
              ))}
            </div>
          </section>
        )}
        <div className="grid-2">
          {!!entries?.length && (
            <Card title={<span style={{ display: "inline-flex", gap: 8 }}><Ico icon={Trophy} size={18} />ประวัติการแข่งขัน</span>}>
              {entries.map((x) => <div key={x.id} className="list-row"><div className="stack-sm" style={{ gap: 2 }}><strong className="sc-body-sm">{x.competition_name}</strong><span className="sc-body-sm sc-muted">{[x.entered_on && thDate(x.entered_on), x.team_name && `ทีม ${x.team_name}`, x.result].filter(Boolean).join(" · ")}</span></div></div>)}
            </Card>
          )}
          {!!achievements?.length && (
            <Card title={<span style={{ display: "inline-flex", gap: 8 }}><Ico icon={Medal} size={18} />ความสำเร็จ</span>}>
              {achievements.map((x) => <div key={x.id} className="list-row"><div className="stack-sm" style={{ gap: 2 }}><strong className="sc-body-sm">{x.title}</strong><span className="sc-body-sm sc-muted">{[x.issuer, x.awarded_on && thDate(x.awarded_on)].filter(Boolean).join(" · ")}</span></div></div>)}
            </Card>
          )}
          {!!certs?.length && (
            <Card title={<span style={{ display: "inline-flex", gap: 8 }}><Ico icon={FileBadge} size={18} />ใบประกาศ</span>}>
              {certs.map((x) => (
                <div key={x.id} className="list-row"><div className="stack-sm" style={{ gap: 2 }}><strong className="sc-body-sm">{x.title}</strong><span className="sc-body-sm sc-muted">{[x.issuer, x.issued_on && thDate(x.issued_on)].filter(Boolean).join(" · ")}</span></div>
                  <span className="inline-form sc-body-sm">
                    {x.file_path && urls.get(x.file_path) && <a href={urls.get(x.file_path)} target="_blank" rel="noopener noreferrer"><Download size={14} aria-hidden /> ไฟล์</a>}
                    {x.credential_url && <a href={x.credential_url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={14} aria-hidden /> ตรวจสอบ</a>}
                  </span></div>
              ))}
            </Card>
          )}
          {!!evidence?.filter((e) => e.url).length && (
            <Card title={<span style={{ display: "inline-flex", gap: 8 }}><Ico icon={Award} size={18} />หลักฐานทักษะ</span>}>
              {evidence.filter((e) => e.url).map((e) => <div key={e.id} className="list-row"><span className="sc-body-sm">{name.get(e.skill_id)} · {e.title}</span><a className="sc-body-sm" href={e.url!} target="_blank" rel="noopener noreferrer nofollow">เปิด</a></div>)}
            </Card>
          )}
        </div>
        <p className="sc-body-sm sc-muted" style={{ textAlign: "center" }}>หน้านี้แสดงเฉพาะข้อมูลที่เจ้าของเลือกเปิดเผย · <Link href="/">StudentCompete</Link></p>
      </main>
    </div>
  );
}
