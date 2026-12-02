import type { Metadata } from "next";
import { Lock, Search, SearchX, Tent } from "@/components/ui/icons";
import { describeCompetition, listCompetitions } from "@/lib/data/competitions";
import { competitionStatus, type CompetitionStatus } from "@/lib/domain/matching";
import { getOptionLists } from "@/lib/catalog/options";
import { Card, Ico, LinkButton } from "@/components/ui/core";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { CompetitionCard } from "@/components/ui/skill";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { DEFAULT_OG_IMAGE, SITE_NAME, absoluteUrl, jsonLdHtml, thaiYear } from "@/lib/seo";
import { categoryLabel } from "@/lib/options";

type SP = { q?: string; category?: string; status?: string; level?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams;
  const year = thaiYear();
  const cat = sp.category?.trim().slice(0, 60);
  const title = cat ? `รวมงานแข่ง ${cat} ${year} สำหรับนักเรียน นักศึกษา` : `รวมงานแข่งขัน ${year} สำหรับนักเรียน นักศึกษา เปิดรับสมัคร`;
  const description = cat
    ? `รวมงานแข่งขันหมวด ${cat} ปี ${year} สำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย ดูวันปิดรับสมัคร คุณสมบัติ รูปแบบการแข่ง และลิงก์สมัครที่เว็บไซต์ผู้จัด`
    : `รวมงานแข่งขันปี ${year} สำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย ทั้ง AI เขียนโปรแกรม นวัตกรรม วิทยาศาสตร์ ออกแบบ ธุรกิจ ดูวันปิดรับสมัครและสมัครที่เว็บไซต์ผู้จัดได้ทันที`;
  const url = cat ? `/explore?category=${encodeURIComponent(cat)}` : "/explore";
  // Searches and status/level filters are near-duplicates of the main list: let Google follow their links but not index them.
  const filtered = !!(sp.q || sp.status || sp.level);
  return {
    title, description,
    alternates: { canonical: url },
    robots: filtered ? { index: false, follow: true } : undefined,
    openGraph: { type: "website", siteName: SITE_NAME, locale: "th_TH", url, title, description, images: [DEFAULT_OG_IMAGE] },
  };
}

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

  const listed = items.filter(({ c }) => !c.is_sample).slice(0, 100);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: sp.category ? `รวมงานแข่ง ${sp.category}` : "รวมงานแข่งขันสำหรับนักเรียนและนักศึกษา",
    numberOfItems: listed.length,
    itemListElement: listed.map(({ c }, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(`/explore/${c.id}`), name: c.title })),
  };

  return (
    <Page>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <PageHeader title={sp.category ? `รวมงานแข่ง ${categoryLabel(sp.category)}` : "รวมงานแข่งขันสำหรับนักเรียนและนักศึกษา"}
        description={`งานแข่งขันปี ${thaiYear()} ที่เปิดรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย ข้อมูลมาจากผู้จัดอย่างเป็นทางการ ตรวจสอบรายละเอียดล่าสุดที่เว็บไซต์ผู้จัดก่อนสมัครเสมอ`}
        actions={<><LinkButton href="/explore/camps" icon={Tent} variant="ghost">ดูค่ายวิชาการ</LinkButton><LinkButton href="/signup" icon={Lock} variant="outline">สมัครฟรีเพื่อดูความพร้อมของคุณ</LinkButton></>} />
      <form className="row" role="search" action="/explore" style={{ gap: 8 }}>
        <div className="sc-control" style={{ flex: "1 1 280px" }}>
          <Ico icon={Search} size={16} />
          <input name="q" defaultValue={q} placeholder="ชื่อการแข่งขัน ผู้จัด หรือหัวข้อ" aria-label="คำค้นหา" maxLength={100} />
        </div>
        {sp.category && <input type="hidden" name="category" value={sp.category} />}
        <button type="submit" className="sc-btn sc-btn--secondary">ค้นหา</button>
      </form>
      <div className="stack-sm">
        <div className="row" aria-label="หมวด">{chip("category", undefined, "ทุกหมวด")}{lists.compCategories.map((c) => chip("category", c, categoryLabel(c)))}</div>
        <div className="row" aria-label="สถานะ">{chip("status", undefined, "ยังเปิดรับ")}{chip("status", "closing-soon", "ใกล้ปิดรับ")}{chip("status", "closed", "ปิดรับแล้ว")}
          {chip("level", "high_school", "สำหรับนักเรียนมัธยม")}{chip("level", "university", "สำหรับนักศึกษามหาวิทยาลัย")}</div>
      </div>
      {rows.some((r) => r.is_sample) && <Alert tone="warning" title="มีข้อมูลตัวอย่าง">รายการที่ติดป้าย &quot;ตัวอย่างสมมติ&quot; ใช้สำหรับทดสอบระบบเท่านั้น ไม่ใช่การแข่งขันจริง</Alert>}
      <h2 className="sc-sr-only">รายการการแข่งขัน</h2>
      <p className="sc-body-sm sc-muted" style={{ margin: 0 }} aria-live="polite">พบ {items.length} รายการ</p>
      {items.length ? (
        <Grid min={280}>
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
