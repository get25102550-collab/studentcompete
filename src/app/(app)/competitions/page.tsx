import type { Metadata } from "next";
import { Search, SearchX, Sparkles } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { describeCompetition, listCompetitions, profileForMatch, toMatchInput } from "@/lib/data/competitions";
import { getMyLevelMap } from "@/lib/data/skills";
import { matchCompetition, type CompetitionStatus } from "@/lib/domain/matching";
import { aiConfigured, embedForUser, toPgVector } from "@/lib/ai/gemini";
import { getOptionLists } from "@/lib/catalog/options";
import { Card, Ico, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { CompetitionCard } from "@/components/ui/skill";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { BookmarkButton } from "@/components/competitions/bookmark-button";

export const metadata: Metadata = { title: "ค้นหาการแข่งขัน" };
type SP = { q?: string; category?: string; status?: string; level?: string; mode?: string };

export default async function CompetitionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  const q = (sp.q ?? "").trim().slice(0, 100);
  let semanticNote: string | null = null;
  let similarity = new Map<string, number>();
  let rows;
  if (q && sp.mode === "semantic") {
    const v = aiConfigured() ? await embedForUser(user.id, q, "semantic_search") : null;
    if (v) {
      const { data } = await supabase.rpc("match_competitions", { p_embedding: toPgVector(v), p_count: 30 });
      similarity = new Map((data ?? []).map((d) => [d.id, d.similarity]));
      rows = (await listCompetitions({ ids: [...similarity.keys()], category: sp.category })).data.sort((a, b) => (similarity.get(b.id) ?? 0) - (similarity.get(a.id) ?? 0));
    } else {
      semanticNote = "ค้นหาตามความหมายใช้ไม่ได้ในขณะนี้ (AI ไม่พร้อมใช้งาน) จึงแสดงผลจากการค้นหาด้วยคำแทน";
    }
  }
  rows ??= (await listCompetitions({ q, category: sp.category })).data;

  const [levels, { data: bm }] = await Promise.all([getMyLevelMap(user.id), supabase.from("competition_bookmarks").select("competition_id").eq("user_id", user.id)]);
  const saved = new Set((bm ?? []).map((b) => b.competition_id));
  const inputs = await toMatchInput(rows);
  const mp = profileForMatch(profile);
  let items = rows.map((c, i) => ({ c, m: matchCompetition(mp, inputs[i], levels, { similarity: similarity.get(c.id) }) }));
  if (sp.status) items = items.filter((x) => x.m.status === (sp.status as CompetitionStatus) || (sp.status === "open" && x.m.status === "closing-soon"));
  else items = items.filter((x) => x.m.status !== "closed");
  if (sp.level === "mine") items = items.filter((x) => profile.education_level && x.c.eligibility_levels.includes(profile.education_level));

  const chip = (key: keyof SP, value: string | undefined, label: string) => {
    const params = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    const on = (sp[key] ?? undefined) === value;
    if (value) params.set(key, value); else params.delete(key);
    return <a key={label} href={`/competitions?${params}`} className="sc-chip" aria-current={on ? "true" : undefined} style={{ textDecoration: "none" }}>{label}</a>;
  };

  return (
    <Page>
      <PageHeader title="ค้นหาการแข่งขัน" description="ข้อมูลการแข่งขันมาจากผู้จัดอย่างเป็นทางการ ตรวจสอบรายละเอียดล่าสุดที่เว็บไซต์ผู้จัดก่อนสมัครเสมอ"
        actions={<LinkButton href="/competitions/matches" icon={Sparkles}>ดูการจับคู่สำหรับคุณ</LinkButton>} />
      <form className="row" role="search" action="/competitions" style={{ gap: 8 }}>
        <div className="sc-control" style={{ flex: "1 1 280px" }}>
          <Ico icon={Search} size={16} />
          <input name="q" defaultValue={q} placeholder="ชื่อการแข่งขัน ผู้จัด หรือหัวข้อ" aria-label="คำค้นหา" maxLength={100} />
        </div>
        <div className="sc-control sc-control--select" style={{ flex: "0 0 auto", minWidth: 180 }}>
          <select name="mode" defaultValue={sp.mode ?? "keyword"} aria-label="วิธีค้นหา">
            <option value="keyword">ค้นหาด้วยคำ</option>
            <option value="semantic">ค้นหาตามความหมาย (AI)</option>
          </select>
        </div>
        {sp.category && <input type="hidden" name="category" value={sp.category} />}
        <button type="submit" className="sc-btn sc-btn--secondary">ค้นหา</button>
      </form>
      <div className="stack-sm">
        <div className="row" aria-label="หมวด">{chip("category", undefined, "ทุกหมวด")}{(await getOptionLists()).compCategories.map((c) => chip("category", c, c))}</div>
        <div className="row" aria-label="สถานะ">{chip("status", undefined, "ยังเปิดรับ")}{chip("status", "closing-soon", "ใกล้ปิดรับ")}{chip("status", "closed", "ปิดรับแล้ว")}{chip("level", "mine", "ตรงกับระดับการศึกษาของฉัน")}</div>
      </div>
      {semanticNote && <Alert tone="warning">{semanticNote}</Alert>}
      {rows.some((r) => r.is_sample) && <Alert tone="warning" title="มีข้อมูลตัวอย่าง">รายการที่ติดป้าย &quot;ตัวอย่างสมมติ&quot; ใช้สำหรับทดสอบระบบเท่านั้น ไม่ใช่การแข่งขันจริง</Alert>}
      <p className="sc-body-sm sc-muted" style={{ margin: 0 }} aria-live="polite">พบ {items.length} รายการ</p>
      {items.length ? (
        <Grid min={240}>
          {items.map(({ c, m }) => {
            const d = describeCompetition(c);
            return <CompetitionCard key={c.id} href={`/competitions/${c.id}`} title={c.title} organizer={c.organizer} category={c.category} status={m.status} deadline={d.deadline}
              format={d.format} eligibility={d.eligibility} location={d.location} poster={c.poster_url} recommendation={m.recommendation} sample={c.is_sample}
              actions={<BookmarkButton competitionId={c.id} saved={saved.has(c.id)} />} />;
          })}
        </Grid>
      ) : (
        <Card><EmptyState icon={SearchX} title="ไม่พบการแข่งขันที่ตรงกับเงื่อนไข" description="ลองลบตัวกรองหรือเปลี่ยนคำค้นหา" primary={<LinkButton href="/competitions" variant="outline" size="sm">ล้างตัวกรอง</LinkButton>} /></Card>
      )}
    </Page>
  );
}
