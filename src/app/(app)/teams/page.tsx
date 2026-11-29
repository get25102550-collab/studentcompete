import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search, Sparkles, Users } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getMyLevelMap } from "@/lib/data/skills";
import { skillNameMap, TEAM_TABS, toPerson } from "@/lib/data/teams";
import { matchTeam } from "@/lib/domain/matching";
import { levelName } from "@/lib/domain/levels";
import { Badge, Card, Ico, LinkButton, LinkTabs, Tag } from "@/components/ui/core";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import { Grid, Page, PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "ค้นหาทีม" };

export default async function FindTeams({ searchParams }: { searchParams: Promise<{ q?: string; competition?: string; fit?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  let query = supabase.from("teams")
    .select("id,name,description,capacity,is_recruiting,owner_id,competition_id,competitions(id,title,category),team_members(user_id),team_positions(id,title,skill_id,min_level,is_open)")
    .eq("is_recruiting", true).order("created_at", { ascending: false }).limit(60);
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, "")}%,description.ilike.%${q.replace(/[%,()]/g, "")}%`);
  if (sp.competition && /^[0-9a-f-]{36}$/i.test(sp.competition)) query = query.eq("competition_id", sp.competition);
  const [{ data: teams, error }, levels, names, { data: comps }] = await Promise.all([
    query, getMyLevelMap(user.id), skillNameMap(),
    supabase.from("competitions").select("id,title").eq("is_published", true).order("title"),
  ]);
  const me = toPerson(profile, levels);
  const rows = (teams ?? [])
    .filter((t) => !t.team_members.some((m) => m.user_id === user.id))
    .map((t) => ({ t, m: matchTeam(me, { id: t.id, memberCount: t.team_members.length, capacity: t.capacity, competitionCategory: t.competitions?.category ?? null, positions: t.team_positions }, names) }))
    .filter((x) => sp.fit !== "1" || x.m.fitPositionIds.length > 0)
    .sort((a, b) => b.m.score - a.m.score);

  return (
    <Page>
      <PageHeader title="ทีม" description="หาทีมที่กำลังรับสมาชิก ชวนเพื่อนที่มีทักษะเสริมกัน และทำงานร่วมกันในพื้นที่ทำงานส่วนตัวของทีม"
        actions={<LinkButton href="/teams/new" icon={Plus}>สร้างทีม</LinkButton>} />
      <LinkTabs tabs={TEAM_TABS} active="find" />
      <form className="filter-bar" role="search" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <div className="sc-control" style={{ flex: "1 1 240px" }}>
          <Ico icon={Search} size={16} />
          <input name="q" defaultValue={q} placeholder="ค้นหาชื่อทีมหรือคำอธิบาย" aria-label="ค้นหาทีม" maxLength={80} />
        </div>
        <div className="sc-control sc-control--select" style={{ flex: "0 1 260px" }}>
          <select name="competition" defaultValue={sp.competition ?? ""} aria-label="กรองตามการแข่งขัน">
            <option value="">ทุกการแข่งขัน</option>
            {(comps ?? []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
        <label className="sc-choice" style={{ margin: 0 }}><input type="checkbox" name="fit" value="1" defaultChecked={sp.fit === "1"} /><span>เฉพาะตำแหน่งที่ทักษะฉันถึงเกณฑ์</span></label>
        <button className="sc-btn sc-btn--secondary sc-btn--sm" type="submit">ค้นหา</button>
      </form>
      {error ? <ErrorState description="โหลดรายชื่อทีมไม่สำเร็จ ลองรีเฟรชหน้านี้" /> : rows.length === 0 ? (
        <Card><EmptyState icon={Users} title={q || sp.competition || sp.fit ? "ไม่พบทีมที่ตรงกับตัวกรอง" : "ยังไม่มีทีมที่เปิดรับสมาชิก"}
          description="ลองล้างตัวกรอง หรือสร้างทีมของคุณเองแล้วเชิญเพื่อนที่มีทักษะเสริมกัน"
          primary={<LinkButton href="/teams/new" size="sm" icon={Plus}>สร้างทีม</LinkButton>}
          secondary={(q || sp.competition || sp.fit) ? <LinkButton href="/teams" size="sm" variant="outline">ล้างตัวกรอง</LinkButton> : undefined} /></Card>
      ) : (
        <Grid min={300}>
          {rows.map(({ t, m }) => {
            const open = t.team_positions.filter((p) => p.is_open);
            const full = t.team_members.length >= t.capacity;
            return (
              <Card key={t.id} as="article" interactive className="team-card">
                <div className="stack-sm">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                    <h3 className="sc-card__title"><Link href={`/teams/${t.id}`} className="stretched">{t.name}</Link></h3>
                    <Badge tone={full ? "neutral" : "success"} size="sm">{t.team_members.length}/{t.capacity} คน</Badge>
                  </div>
                  {t.competitions && <span className="sc-body-sm sc-secondary">{t.competitions.title}</span>}
                  {t.description && <p className="sc-body-sm sc-secondary clamp-2" style={{ margin: 0 }}>{t.description}</p>}
                  {open.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {open.slice(0, 4).map((p) => (
                        <Tag key={p.id}>{p.title}{p.skill_id && p.min_level ? ` · ${names.get(p.skill_id) ?? ""} ${levelName(p.min_level as 1)}+` : ""}</Tag>
                      ))}
                    </div>
                  )}
                  <p className="sc-body-sm" style={{ margin: 0, display: "flex", gap: 6, color: "var(--color-text-secondary)" }}>
                    <Ico icon={Sparkles} size={14} /><span>{m.reasons.slice(0, 2).join(" · ")}</span>
                  </p>
                </div>
              </Card>
            );
          })}
        </Grid>
      )}
    </Page>
  );
}
