import type { Metadata } from "next";
import { CalendarCheck, ExternalLink, EyeOff, Gift, Mail, ShieldCheck, Tent, Trophy, Users } from "lucide-react";
import { Card, Ico, LinkButton } from "@/components/ui/core";
import { Grid, Page, PageHeader } from "@/components/ui/page";
import { CONTACT_EMAIL } from "@/components/shell/site-chrome";
import { getLandingData } from "@/lib/data/landing";
import { thDate } from "@/lib/format";
import { DEFAULT_OG_IMAGE, SITE_NAME } from "@/lib/seo";

export const revalidate = 600;

const TITLE = "เกี่ยวกับเรา";
const DESCRIPTION = "StudentCompete คือเว็บรวมงานแข่งขันและค่ายวิชาการสำหรับนักเรียนมัธยมและนักศึกษา ทำโดยนักเรียน ใช้งานฟรี ทุกรายการอ้างอิงจากประกาศของผู้จัดและลิงก์ไปสมัครที่เว็บไซต์ผู้จัดโดยตรง";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "th_TH", url: "/about", title: `${TITLE} · ${SITE_NAME}`, description: DESCRIPTION, images: [DEFAULT_OG_IMAGE] },
};

const CHECKS = [
  { icon: ExternalLink, title: "มาจากประกาศของผู้จัดเท่านั้น", body: "ทุกรายการเพิ่มจากประกาศหรือเว็บไซต์ทางการของผู้จัด และปุ่มสมัครจะพาไปที่เว็บไซต์ของผู้จัดโดยตรง เราไม่รับสมัครแทนและไม่เก็บค่าสมัคร" },
  { icon: CalendarCheck, title: "มีวันที่ตรวจสอบล่าสุดกำกับ", body: "ทีมงานต้องตรวจข้อมูลกับแหล่งทางการก่อนเผยแพร่ทุกครั้ง และทุกหน้าจะบอกวันที่ตรวจล่าสุด ให้คุณรู้ว่าข้อมูลใหม่แค่ไหน" },
  { icon: EyeOff, title: "ปิดรับแล้วซ่อนให้อัตโนมัติ", body: "รายการที่เลยวันปิดรับสมัครจะหายจากหน้าหลักเอง คุณจะไม่ต้องเสียเวลากับงานที่สมัครไม่ได้แล้ว" },
];

const PROMISES = [
  { icon: Gift, title: "ใช้งานฟรี", body: "ดูรายการแข่งขันและค่ายได้โดยไม่ต้องสมัคร ถ้าสมัครบัญชีก็ไม่มีค่าใช้จ่าย" },
  { icon: ShieldCheck, title: "ดูแลข้อมูลตาม PDPA", body: "เราไม่ขายข้อมูลส่วนตัวและไม่ใช้ข้อมูลเพื่อโฆษณา คุณลบบัญชีและข้อมูลทั้งหมดได้เองทุกเมื่อ" },
  { icon: Users, title: "ทำโดยนักเรียน เพื่อนักเรียน", body: "เราอยากให้การหางานแข่งไม่ต้องไล่ดูหลายเพจ และอยากให้ทุกคนรู้ว่าตัวเองพร้อมแค่ไหนก่อนลงสมัคร" },
];

export default async function AboutPage() {
  const data = await getLandingData();
  return (
    <Page narrow>
      <PageHeader eyebrow="เกี่ยวกับเรา" title="รวมโอกาสแข่งขันไว้ในที่เดียว ให้นักเรียนเจอง่ายขึ้น"
        description="StudentCompete คือเว็บรวมงานแข่งขันและค่ายวิชาการสำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย งานแข่งดี ๆ มักกระจายอยู่ตามเพจและเว็บไซต์หลายที่ และหลายครั้งเราเห็นประกาศตอนที่ปิดรับไปแล้ว เราจึงรวบรวมไว้ที่นี่ พร้อมเครื่องมือช่วยประเมินทักษะ หาทีม และเก็บผลงาน" />

      {data.openCompetitions > 0 && (
        <div className="about-stats" aria-label="ตัวเลขตอนนี้">
          <div><strong>{data.openCompetitions}</strong><span>การแข่งขันที่เปิดรับอยู่</span></div>
          {data.openCamps > 0 && <div><strong>{data.openCamps}</strong><span>ค่ายวิชาการที่เปิดรับอยู่</span></div>}
          <div><strong>{data.organizerCount}</strong><span>ผู้จัดที่เรารวบรวมไว้</span></div>
          {data.lastChecked && <div><strong className="about-stats__date">{thDate(data.lastChecked)}</strong><span>ตรวจข้อมูลล่าสุด</span></div>}
        </div>
      )}

      <section id="data" className="stack" style={{ scrollMarginTop: 80 }}>
        <h2 className="sc-h3" style={{ margin: 0 }}>เราตรวจข้อมูลอย่างไร</h2>
        <Grid min={220}>
          {CHECKS.map((c) => (
            <Card key={c.title}>
              <span className="sc-stat__icon" style={{ alignSelf: "flex-start" }}><Ico icon={c.icon} size={18} /></span>
              <h3 className="sc-card__title" style={{ margin: 0 }}>{c.title}</h3>
              <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>{c.body}</p>
            </Card>
          ))}
        </Grid>
      </section>

      <section className="stack">
        <h2 className="sc-h3" style={{ margin: 0 }}>สิ่งที่เราสัญญา</h2>
        <Grid min={220}>
          {PROMISES.map((c) => (
            <Card key={c.title}>
              <span className="sc-stat__icon" style={{ alignSelf: "flex-start" }}><Ico icon={c.icon} size={18} /></span>
              <h3 className="sc-card__title" style={{ margin: 0 }}>{c.title}</h3>
              <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>{c.body}</p>
            </Card>
          ))}
        </Grid>
      </section>

      <Card id="contact" title="ติดต่อเรา" subtitle="เจอข้อมูลผิด อยากให้เพิ่มงานแข่ง หรือเป็นผู้จัดที่อยากประชาสัมพันธ์ ส่งอีเมลมาได้เลย">
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <LinkButton href={`mailto:${CONTACT_EMAIL}`} icon={Mail}>{CONTACT_EMAIL}</LinkButton>
          <LinkButton href="/explore" icon={Trophy} variant="outline">ดูการแข่งขันที่เปิดรับ</LinkButton>
          <LinkButton href="/explore/camps" icon={Tent} variant="ghost">ดูค่ายวิชาการ</LinkButton>
        </div>
      </Card>
    </Page>
  );
}
