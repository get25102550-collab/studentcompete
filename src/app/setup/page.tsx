import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "ยังไม่ได้ตั้งค่าระบบ · StudentCompete", robots: { index: false } };

export default function SetupRequired() {
  return (
    <main style={{ maxWidth: 560, margin: "80px auto", padding: "0 20px" }}>
      <div className="sc-card">
        <h1 className="sc-h3">ระบบยังไม่พร้อมใช้งาน</h1>
        <p className="sc-body sc-muted">
          เว็บไซต์นี้ยังไม่ได้เชื่อมต่อฐานข้อมูล การสมัคร เข้าสู่ระบบ และข้อมูลส่วนตัวจึงยังใช้ไม่ได้ในตอนนี้
        </p>
        <p className="sc-body-sm sc-muted">
          ผู้ดูแลระบบ: ตั้งค่า NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY และ SUPABASE_SECRET_KEY แล้ว deploy ใหม่ (ดู README)
        </p>
        <p><Link href="/">กลับหน้าแรก</Link></p>
      </div>
    </main>
  );
}
