import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Wordmark } from "@/components/ui/core";
import { SiteNav } from "@/components/shell/site-nav";
import { NeuralField } from "@/components/motion/neural-field";

export const CONTACT_EMAIL = "studentcompete@gmail.com";

/**
 * Header for public pages (explore, camps, about, legal). Same brand size, links and
 * buttons as the landing page header, so moving between pages feels like one site.
 */
export function SiteHeader({ loginNext }: { loginNext?: string }) {
  return (
    <header className="sc-topnav site-header">
      <Link href="/" prefetch={false} aria-label="StudentCompete หน้าแรก"><Wordmark size={20} /></Link>
      <SiteNav />
      <span className="sc-topnav__actions">
        <LanguageSwitch compact />
        <ThemeToggle className="sc-btn--sm" />
        <Link href="/signup" className="sc-btn sc-btn--ghost sc-btn--sm hide-mobile" style={{ textDecoration: "none" }}>สมัครใช้งานฟรี</Link>
        <Link href={loginNext ? `/login?next=${encodeURIComponent(loginNext)}` : "/login"} className="sc-btn sc-btn--primary sc-btn--sm" style={{ textDecoration: "none" }}>เข้าสู่ระบบ</Link>
      </span>
    </header>
  );
}

/** Footer for public pages. Mirrors the landing page footer: who runs the site, how to reach us, legal pages. */
export function SiteFooter() {
  return (
    <footer className="lp-footer site-footer">
      <NeuralField variant="panel" />
      <div className="lp-wrap lp-footer__grid lp-footer__grid--4">
        <div className="stack-sm">
          <Wordmark size={18} />
          <p className="lp-muted lp-small" style={{ margin: 0, maxWidth: 340 }}>เว็บรวมงานแข่งขันและค่ายวิชาการสำหรับนักเรียนมัธยมและนักศึกษา ทำโดยนักเรียน ใช้งานฟรี</p>
          <a className="lp-small" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </div>
        <nav className="lp-footer__col" aria-label="สำรวจ">
          <strong>สำรวจ</strong>
          <Link href="/explore" prefetch={false}>การแข่งขันที่เปิดรับ</Link>
          <Link href="/explore/camps" prefetch={false}>ค่ายวิชาการ</Link>
          <Link href="/signup" prefetch={false}>สมัครใช้งานฟรี</Link>
        </nav>
        <nav className="lp-footer__col" aria-label="เกี่ยวกับ">
          <strong>เกี่ยวกับ</strong>
          <Link href="/about" prefetch={false}>เกี่ยวกับเรา</Link>
          <Link href="/about#data" prefetch={false}>เราตรวจข้อมูลอย่างไร</Link>
          <a href={`mailto:${CONTACT_EMAIL}`}>ติดต่อเรา</a>
        </nav>
        <nav className="lp-footer__col" aria-label="กฎหมาย">
          <strong>กฎหมาย</strong>
          <Link href="/legal/privacy" prefetch={false}>นโยบายความเป็นส่วนตัว</Link>
          <Link href="/legal/terms" prefetch={false}>ข้อกำหนดการใช้งาน</Link>
        </nav>
      </div>
      <div className="lp-wrap lp-footer__bottom lp-muted lp-small">© 2026 StudentCompete · ข้อมูลการแข่งขันอ้างอิงจากประกาศของผู้จัด ตรวจสอบรายละเอียดล่าสุดที่เว็บไซต์ผู้จัดก่อนสมัครเสมอ</div>
    </footer>
  );
}
