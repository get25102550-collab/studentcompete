import type { Metadata } from "next";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "ยังไม่ได้ตั้งค่าระบบ", robots: { index: false } };

export default async function SetupRequired({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const missingProfile = reason === "profile" && isSupabaseConfigured();
  return (
    <main style={{ maxWidth: 560, margin: "80px auto", padding: "0 20px" }}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}><LanguageSwitch /></div>
      <div className="sc-card">
        <h1 className="sc-h3">ระบบยังไม่พร้อมใช้งาน</h1>
        {missingProfile ? (
          <>
            <p className="sc-body sc-muted">
              คุณเข้าสู่ระบบแล้ว แต่ระบบหาข้อมูลโปรไฟล์ของคุณไม่พบ มักเกิดจากฐานข้อมูลยังไม่ได้สร้างตาราง (ยังไม่ได้รัน migrations)
            </p>
            <p className="sc-body-sm sc-muted">
              ผู้ดูแลระบบ: รันไฟล์ใน supabase/migrations ทั้งหมดในโปรเจกต์ Supabase ที่เว็บนี้เชื่อมอยู่ แล้วรัน
              <code> insert into public.profiles (id) select id from auth.users on conflict do nothing;</code>
            </p>
            <form action={signOut}><button type="submit" className="sc-btn sc-btn--outline sc-btn--sm">ออกจากระบบ</button></form>
          </>
        ) : (
          <>
            <p className="sc-body sc-muted">
              เว็บไซต์นี้ยังไม่ได้เชื่อมต่อฐานข้อมูล การสมัคร เข้าสู่ระบบ และข้อมูลส่วนตัวจึงยังใช้ไม่ได้ในตอนนี้
            </p>
            <p className="sc-body-sm sc-muted">
              ผู้ดูแลระบบ: ตั้งค่า NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY และ SUPABASE_SECRET_KEY แล้ว deploy ใหม่ (ดู README)
            </p>
          </>
        )}
        <p><Link href="/">กลับหน้าแรก</Link></p>
      </div>
    </main>
  );
}
