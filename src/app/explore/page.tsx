import type { Metadata } from "next";
import { Lock, Search, SearchX } from "@/components/ui/icons";
import { describeCompetition, listCompetitions } from "@/lib/data/competitions";
import { competitionStatus, type CompetitionStatus } from "@/lib/domain/matching";
import { getOptionLists } from "@/lib/catalog/options";
import { Card, Ico, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { CompetitionCard } from "@/components/ui/skill";
import { Grid, Page, PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "ค้นหาการแข่งขัน", description: "การแข่งขันสำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย จากผู้จัดอย่างเป็นทางการ" };
type SP = { q?: string; category?: string; status?: string; level?: string };

export default async function ExplorePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const [{ data: rows }, lists] = await Promise.all([listCompetitions({ q, category: sp.category }), getOptionLists()]);
  let items = rows.map((c) => ({ c, status: competitionStatus(c.deadline) }));
  if (sp.status) items = items.filter((x) => x.status === (sp.status as CompetitionStatus));
  else items = items.filter((x) => x.status !== "closed");
  if (sp.level === "high_school" || sp.level === "university") items = items.filter((x) => x.c.eligibility_levels.includes(sp.level as "high_school" | "university"));

  const chip = (key: keyof SP, value: string | undefined, label: string) => {
    const params = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    const on = (sp[key] ?? undefined) === value;
    if (value) params.set(key, value); else params.delete(key);
    return <a key={label} href={`/explore?${params}`} className="sc-chip" aria-current={on ? "true" : undefined} style={{ textDecoration: "none" }}>{label}</a>;
  };

  return (
    <Page>
      <PageHeader title="ค้นหาการแข่งขัน" description="ข้อมูลการแข่งขันมาจากผู้จัดอย่างเป็นทางการ ตรวจสอบรายละเอียดล่าสุดที่เว็บไซต์ผู้จัดก่อนสมัครเสมอ"
        actions={<LinkButton href="/signup" icon={Lock} variant="outline">สมัครฟรีเพื่อดูความพร้อมของคุณ</LinkButton>} />
      <form className="row" role="search" action="/explore" style={{ gap: 8 }}>
        <div className="sc-control" style={{ flex: "1 1 280px" }}>
          <Ico icon={Search} size={16} />
          <input name="q" defaultValue={q} placeholder="ชื่อการแข่งขัน ผู้จัด หรือหัวข้อ" aria-label="คำค้นหา" maxLength={100} />
        </div>
        {sp.category && <input type="hidden" name="category" value={sp.category} />}
        <button type="submit" className="sc-btn sc-btn--secondary">ค้นหา</button>
      </form>
      <div className="stack-sm">
        <div className="row" aria-label="หมวด">{chip("category", undefined, "ทุกหมวด")}{lists.compCategories.map((c) => chip("category", c, c))}</div>
        <div className="row" aria-label="สถานะ">{chip("status", undefined, "ยังเปิดรับ")}{chip("status", "closing-soon", "ใกล้ปิดรับ")}{chip("status", "closed", "ปิดรับแล้ว")}
          {chip("level", "high_school", "สำหรับนักเรียนมัธยม")}{chip("level", "university", "สำหรับนักศึกษามหาวิทยาลัย")}</div>
      </div>
      {rows.some((r) => r.is_sample) && <Alert tone="warning" title="มีข้อมูลตัวอย่าง">รายการที่ติดป้าย &quot;ตัวอย่างสมมติ&quot; ใช้สำหรับทดสอบระบบเท่านั้น ไม่ใช่การแข่งขันจริง</Alert>}
      <p className="sc-body-sm sc-muted" style={{ margin: 0 }} aria-live="polite">พบ {items.length} รายการ</p>
      {items.length ? (
        <Grid min={240}>
          {items.map(({ c, status }) => {
            const d = describeCompetition(c);
            return <CompetitionCard key={c.id} href={`/explore/${c.id}`} title={c.title} organizer={c.organizer} category={c.category} status={status} deadline={d.deadline}
              format={d.format} eligibility={d.eligibility} location={d.location} poster={c.poster_url} sample={c.is_sample} />;
          })}
        </Grid>
      ) : (
        <Card><EmptyState icon={SearchX} title="ไม่พบการแข่งขันที่ตรงกับเงื่อนไข" description="ลองลบตัวกรองหรือเปลี่ยนคำค้นหา" primary={<LinkButton href="/explore" variant="outline" size="sm">ล้างตัวกรอง</LinkButton>} /></Card>
      )}
    </Page>
  );
}
