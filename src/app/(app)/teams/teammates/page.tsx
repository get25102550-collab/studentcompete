import type { Metadata } from "next";
import { FolderOpen, Send, Sparkles, UserSearch } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getMyLevelMap } from "@/lib/data/skills";
import { avatarUrls } from "@/lib/data/avatars";
import { levelsFor, skillNameMap, TEAM_TABS, toPerson } from "@/lib/data/teams";
import { matchTeammate } from "@/lib/domain/matching";
import { EDU_LABEL, EXPERIENCE_LABEL, TEAM_PREF_LABEL, yearLabel } from "@/lib/options";
import { Avatar, Card, Ico, LinkButton, LinkTabs, Tag } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ActionForm, FormMessage, Select, SubmitButton, Textarea } from "@/components/ui/forms";
import { SkillLevelBadge } from "@/components/ui/skill";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { ThailandMap } from "@/components/teams/thailand-map";
import { TeammateFilters } from "@/components/teams/teammate-filters";
import { provinceOfInstitution } from "@/lib/catalog/institutions";
import { isProvince, isRegionId, regionName, regionOf } from "@/lib/geo/thailand";
import { inviteStudent } from "../actions";

export const metadata: Metadata = { title: "หาเพื่อนร่วมทีม" };

type SP = { q?: string; edu?: string; region?: string; province?: string; inst?: string };
const one = (v: unknown) => (typeof v === "string" ? v : "");

export default async function Teammates({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 80);
  const edu = sp.edu === "high_school" || sp.edu === "university" ? sp.edu : "";
  const province = isProvince(sp.province) ? sp.province : "";
  const region = province ? regionOf(province)! : isRegionId(sp.region) ? sp.region : "";
  const inst = one(sp.inst).trim().slice(0, 160);
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  // Everyone open to invites (Supabase returns at most 1000 rows): the map, counts and
  // school list need all of them; places are worked out from each institution name.
  const [{ data: everyone }, myLevels, names, { data: owned }] = await Promise.all([
    supabase.from("profile_cards").select("*").eq("is_discoverable", true).neq("id", user.id).limit(1000),
    getMyLevelMap(user.id), skillNameMap(),
    supabase.from("teams").select("id,name,team_positions(id,title,is_open)").eq("owner_id", user.id),
  ]);
  const placed = (everyone ?? []).map((p) => ({ p, province: provinceOfInstitution(p.institution) }));
  const ql = q.toLowerCase();
  const byText = placed.filter(({ p }) => (!edu || p.education_level === edu)
    && (!ql || (p.full_name ?? "").toLowerCase().includes(ql) || (p.institution ?? "").toLowerCase().includes(ql)));
  // Map pins count students matching the search and level, in every place, so other areas stay visible.
  const counts: Record<string, number> = {};
  let unplaced = 0;
  for (const { province: pv } of byText) if (pv) counts[pv] = (counts[pv] ?? 0) + 1; else unplaced++;
  const inArea = byText.filter(({ province: pv }) => (!province || pv === province) && (!region || regionOf(pv) === region));
  const schoolCount = new Map<string, number>();
  for (const { p } of inArea) if (p.institution) schoolCount.set(p.institution, (schoolCount.get(p.institution) ?? 0) + 1);
  const schools = [...schoolCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "th"));
  const people = inArea.filter(({ p }) => !inst || p.institution === inst).slice(0, 60).map(({ p }) => p);
  const schoolProvince = inst ? provinceOfInstitution(inst) : null;

  const ids = people.map((p) => p.id!).filter(Boolean);
  const [levels, { data: portfolios }, avatars] = await Promise.all([
    levelsFor(ids),
    // Only portfolios their owners made public appear in this view.
    ids.length ? supabase.from("public_portfolios").select("id,public_handle").in("id", ids) : Promise.resolve({ data: [] as { id: string | null; public_handle: string | null }[] }),
    avatarUrls(people.map((p) => p.avatar_path)),
  ]);
  const handleOf = new Map((portfolios ?? []).filter((x) => x.id && x.public_handle).map((x) => [x.id!, x.public_handle!]));
  const me = toPerson(profile, myLevels);
  const rows = people.map((p) => ({ p, lv: levels.get(p.id!) ?? new Map(), m: matchTeammate(me, toPerson(p, levels.get(p.id!)), names) }))
    .sort((a, b) => b.m.score - a.m.score);
  const teamOpts = (owned ?? []).map((t) => ({ value: t.id, label: t.name }));
  const filtered = !!(q || edu || region || province || inst);
  const area = inst || province || regionName(region);

  return (
    <Page>
      <PageHeader title="หาเพื่อนร่วมทีม" description="แสดงเฉพาะนักเรียนที่เปิดให้ค้นหาโปรไฟล์ได้ เรียงตามทักษะที่เสริมคุณและความสนใจที่ตรงกัน" />
      <LinkTabs tabs={TEAM_TABS} active="teammates" />
      {!profile.is_discoverable && <Alert tone="info" title="โปรไฟล์ของคุณยังไม่เปิดให้ค้นหา" action={<LinkButton href="/settings" size="sm" variant="outline">ตั้งค่าความเป็นส่วนตัว</LinkButton>}>คนอื่นจะไม่เห็นคุณในหน้านี้และไม่สามารถเชิญคุณเข้าทีมได้</Alert>}
      {teamOpts.length === 0 && <Alert tone="info" title="ต้องมีทีมก่อนจึงจะเชิญได้" action={<LinkButton href="/teams/new" size="sm">สร้างทีม</LinkButton>}>คุณดูโปรไฟล์ได้เลย แต่การส่งคำเชิญต้องทำในฐานะหัวหน้าทีม</Alert>}
      <TeammateFilters values={{ q, edu, region, province, inst }} provinceCounts={counts} schools={schools} />
      <div className="tm-layout">
        <ThailandMap counts={counts} unplaced={unplaced} selected={{ region: region || null, province: province || null, schoolProvince }} />
        <div className="stack-sm" style={{ minWidth: 0 }}>
          <p className="sc-body-sm sc-secondary" style={{ margin: 0 }} aria-live="polite">
            {area ? <>พบ {inArea.filter(({ p }) => !inst || p.institution === inst).length} คนใน{area}</> : <>พบ {byText.length} คน</>}
          </p>
      {rows.length === 0 ? (
        <Card>{filtered
          ? <EmptyState icon={UserSearch} title="ไม่พบนักเรียนที่ตรงกับตัวกรอง" description="ลองเลือกภาคหรือจังหวัดอื่นบนแผนที่ หรือล้างตัวกรอง" />
          : <EmptyState icon={UserSearch} title="ยังไม่พบนักเรียนที่เปิดให้ค้นหา" description="เมื่อมีนักเรียนเปิดโปรไฟล์ให้ค้นหาได้ จะปรากฏที่นี่" />}</Card>
      ) : (
        <Grid min={300}>
          {rows.map(({ p, lv, m }) => (
            <Card key={p.id} as="article">
              <div className="stack-sm">
                <div className="person-row">
                  <Avatar name={p.full_name} src={p.avatar_path ? avatars.get(p.avatar_path) : null} size={44} />
                  <div style={{ minWidth: 0 }}>
                    <h3 className="sc-card__title" style={{ margin: 0 }}>{p.full_name}</h3>
                    <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>
                      {[p.education_level && EDU_LABEL[p.education_level], yearLabel(p.education_level, p.academic_year), p.institution].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
                {lv.size > 0 ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {[...lv.entries()].slice(0, 4).map(([sid, l]) => <span key={sid} style={{ display: "inline-flex", gap: 4, alignItems: "center" }} className="sc-body-sm">{names.get(sid)} <SkillLevelBadge level={l} size="sm" /></span>)}
                  </div>
                ) : <span className="sc-body-sm sc-muted">ยังไม่มีผลประเมินทักษะ</span>}
                {(p.interests ?? []).length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{(p.interests ?? []).slice(0, 4).map((i) => <Tag key={i}>{i}</Tag>)}</div>}
                <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>{[p.experience_level && EXPERIENCE_LABEL[p.experience_level], p.team_preference && TEAM_PREF_LABEL[p.team_preference]].filter(Boolean).join(" · ")}</p>
                <p className="sc-body-sm" style={{ margin: 0, display: "flex", gap: 6, color: "var(--color-text-secondary)" }}><Ico icon={Sparkles} size={14} /><span>{m.reasons.slice(0, 2).join(" · ")}</span></p>
                {handleOf.has(p.id!) && (
                  <LinkButton href={`/p/${handleOf.get(p.id!)}`} size="sm" variant="secondary" icon={FolderOpen} target="_blank" rel="noopener" style={{ width: "fit-content" }}>ดูพอร์ตโฟลิโอฉบับเต็ม</LinkButton>
                )}
                {teamOpts.length > 0 && (
                  <details className="invite-details">
                    <summary className="sc-btn sc-btn--outline sc-btn--sm" style={{ width: "fit-content" }}><Ico icon={Send} size={14} />เชิญเข้าทีม</summary>
                    <ActionForm action={inviteStudent} className="stack-sm" style={{ marginTop: 10 }}>
                      <input type="hidden" name="invitee_id" value={p.id!} />
                      <Select name="team_id" options={teamOpts} aria-label="เลือกทีม" />
                      <Textarea name="message" rows={2} maxLength={800} placeholder="ข้อความถึงผู้ได้รับเชิญ (ไม่บังคับ)" aria-label="ข้อความ" />
                      <FormMessage />
                      <SubmitButton size="sm" pendingText="กำลังส่ง">ส่งคำเชิญ</SubmitButton>
                    </ActionForm>
                  </details>
                )}
              </div>
            </Card>
          ))}
        </Grid>
      )}
        </div>
      </div>
    </Page>
  );
}
