import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { Wordmark } from "@/components/ui/core";

export default function NotFound() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "var(--color-background)", position: "relative" }}>
      <div style={{ position: "absolute", top: 16, right: 16 }}><LanguageSwitch /></div>
      <div className="sc-card stack" style={{ maxWidth: 440, textAlign: "center", alignItems: "center" }} data-pop>
        <Wordmark size={18} />
        <h1 className="sc-h2" style={{ margin: 0 }}>ไม่พบหน้านี้</h1>
        <p className="sc-secondary" style={{ margin: 0 }}>ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายไปแล้ว ลองดูการแข่งขันที่เปิดรับอยู่ หรือกลับไปหน้าแรก</p>
        <div className="inline-form" style={{ justifyContent: "center" }}>
          <Link href="/explore" className="sc-btn sc-btn--primary" style={{ textDecoration: "none" }}>ดูการแข่งขัน</Link>
          <Link href="/" className="sc-btn sc-btn--outline" style={{ textDecoration: "none" }}>หน้าแรก</Link>
        </div>
      </div>
    </main>
  );
}
