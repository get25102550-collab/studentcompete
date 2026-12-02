import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { Wordmark } from "@/components/ui/core";
import { NeuralField } from "@/components/motion/neural-field";

export default function NotFound() {
  return (
    <main className="sc-night nf">
      <NeuralField />
      <div style={{ position: "absolute", top: 16, left: 20 }}><Link href="/" aria-label="StudentCompete หน้าแรก" style={{ textDecoration: "none" }}><Wordmark size={18} /></Link></div>
      <div style={{ position: "absolute", top: 12, right: 12 }}><LanguageSwitch /></div>
      <div className="nf__inner" data-pop>
        <span className="nf__code" aria-hidden="true">404</span>
        <h1>ไม่พบหน้านี้</h1>
        <p>ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายไปแล้ว ลองดูการแข่งขันที่เปิดรับอยู่ หรือกลับไปหน้าแรก</p>
        <div className="inline-form" style={{ justifyContent: "center", gap: 12 }}>
          <Link href="/explore" className="sc-btn sc-btn--primary sc-btn--lg" style={{ textDecoration: "none" }}>ดูการแข่งขัน<ArrowRight size={18} aria-hidden /></Link>
          <Link href="/" className="sc-btn sc-btn--outline sc-btn--lg" style={{ textDecoration: "none" }}>หน้าแรก</Link>
        </div>
      </div>
    </main>
  );
}
