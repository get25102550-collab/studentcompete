import Link from "next/link";
import type { Metadata } from "next";
import { Mail, Lock } from "@/components/ui/icons";
import { ActionForm, Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/forms";
import { Alert } from "@/components/ui/feedback";
import { signIn } from "../actions";
import { Captcha } from "@/components/security/captcha";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <div className="stack-sm">
        <h1 className="sc-h1">เข้าสู่ระบบ</h1>
        <p className="sc-secondary" style={{ margin: 0 }}>ยังไม่มีบัญชี? <Link href="/signup">สมัครใช้งานฟรี</Link></p>
      </div>
      {sp.signed_out && <Alert tone="success" title="ออกจากระบบแล้ว" />}
      {sp.account_deleted && <Alert tone="success" title="ลบบัญชีเรียบร้อยแล้ว">ข้อมูลของคุณถูกลบออกจากระบบแล้ว ขอบคุณที่ใช้ StudentCompete</Alert>}
      {sp.error === "link" && <Alert tone="error" title="ลิงก์ไม่ถูกต้องหรือหมดอายุ">ขอลิงก์ใหม่ได้จากหน้าลืมรหัสผ่าน หรือเข้าสู่ระบบอีกครั้ง</Alert>}
      <ActionForm action={signIn} className="stack" refreshOnSuccess={false}>
        <input type="hidden" name="next" value={sp.next ?? ""} />
        <Field label="อีเมล" htmlFor="email" name="email" required>
          <TextInput id="email" name="email" type="email" autoComplete="email" icon={Mail} placeholder="name@school.ac.th" required />
        </Field>
        <Field label="รหัสผ่าน" htmlFor="password" name="password" required>
          <TextInput id="password" name="password" type="password" autoComplete="current-password" icon={Lock} required />
        </Field>
        <div style={{ display: "flex", justifyContent: "flex-end" }}><Link href="/forgot-password" style={{ fontSize: 14 }}>ลืมรหัสผ่าน?</Link></div>
        <Captcha />
        <FormMessage />
        <SubmitButton size="lg" block pendingText="กำลังเข้าสู่ระบบ">เข้าสู่ระบบ</SubmitButton>
      </ActionForm>
      <p className="sc-body-sm sc-muted" style={{ margin: 0, textAlign: "center" }}><Link href="/admin/login">เข้าสู่ระบบสำหรับผู้ดูแลระบบ</Link></p>
      <p className="sc-body-sm sc-muted" style={{ margin: 0, textAlign: "center" }}><Link href="/legal/terms">ข้อกำหนดการใช้งาน</Link> · <Link href="/legal/privacy">นโยบายความเป็นส่วนตัว</Link></p>
    </>
  );
}
