import type { Metadata } from "next";
import { Lock, Trophy } from "@/components/ui/icons";
import { listCamps } from "@/lib/data/camps";
import { LinkButton } from "@/components/ui/core";
import { Page, PageHeader } from "@/components/ui/page";
import { CampList, filterCamps, type CampSP } from "@/components/camps/camp-views";
import { DEFAULT_OG_IMAGE, SITE_NAME, absoluteUrl, jsonLdHtml, thaiYear } from "@/lib/seo";

export async function generateMetadata({ searchParams }: { searchParams: Promise<CampSP> }): Promise<Metadata> {
  const sp = await searchParams;
  const year = thaiYear();
  const cat = sp.category?.trim().slice(0, 60);
  const title = cat ? `รวมค่าย${cat} ${year} สำหรับนักเรียน นักศึกษา` : `รวมค่ายวิชาการ ${year} สำหรับนักเรียน นักศึกษา เปิดรับสมัคร`;
  const description = cat
    ? `รวมค่ายวิชาการหมวด ${cat} ปี ${year} สำหรับนักเรียนมัธยมและนักศึกษา ดูวันปิดรับสมัคร วันจัดค่าย ค่าใช้จ่าย คุณสมบัติ และลิงก์สมัครที่เว็บไซต์ผู้จัด`
    : `รวมค่ายวิชาการปี ${year} สำหรับนักเรียนมัธยมและนักศึกษา ทั้งค่ายวิทยาศาสตร์ คณิตศาสตร์ คอมพิวเตอร์ แพทย์ วิศวะ ดูวันปิดรับสมัคร วันจัดค่าย ค่าใช้จ่าย และสมัครที่เว็บไซต์ผู้จัด`;
  const url = cat ? `/explore/camps?category=${encodeURIComponent(cat)}` : "/explore/camps";
  const filtered = !!(sp.q || sp.status || sp.level);
  return {
    title, description,
    keywords: ["ค่ายวิชาการ", `ค่ายวิชาการ ${year}`, "ค่ายมัธยม", "ค่ายนักเรียน", ...(cat ? [`ค่าย${cat}`] : [])],
    alternates: { canonical: url },
    robots: filtered ? { index: false, follow: true } : undefined,
    openGraph: { type: "website", siteName: SITE_NAME, locale: "th_TH", url, title, description, images: [DEFAULT_OG_IMAGE] },
  };
}

export default async function ExploreCampsPage({ searchParams }: { searchParams: Promise<CampSP> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const { data: rows } = await listCamps({ q, category: sp.category });
  const items = filterCamps(rows, sp);
  const listed = items.slice(0, 100);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: sp.category ? `รวมค่าย${sp.category}` : "รวมค่ายวิชาการสำหรับนักเรียนและนักศึกษา",
    numberOfItems: listed.length,
    itemListElement: listed.map(({ c }, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(`/explore/camps/${c.id}`), name: c.title })),
  };
  return (
    <Page>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <PageHeader title={sp.category ? `รวมค่าย${sp.category}` : "รวมค่ายวิชาการสำหรับนักเรียนและนักศึกษา"}
        description={`ค่ายวิชาการปี ${thaiYear()} ที่เปิดรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย ข้อมูลมาจากผู้จัดอย่างเป็นทางการ ตรวจสอบรายละเอียดล่าสุดที่เว็บไซต์ผู้จัดก่อนสมัครเสมอ`}
        actions={<><LinkButton href="/explore" icon={Trophy} variant="ghost">ดูงานแข่งขัน</LinkButton><LinkButton href="/signup" icon={Lock} variant="outline">สมัครฟรีเพื่อบันทึกค่ายที่สนใจ</LinkButton></>} />
      <CampList base="/explore/camps" sp={sp} items={items}
        levelChips={[{ value: "high_school", label: "สำหรับนักเรียนมัธยม" }, { value: "university", label: "สำหรับนักศึกษามหาวิทยาลัย" }]} />
    </Page>
  );
}
