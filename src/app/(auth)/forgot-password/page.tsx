import Link from "next/link";
import type { Metadata } from "next";
import { Mail } from "@/components/ui/icons";
import { ActionForm, Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/forms";
import { requestPasswordReset } from "../actions";
import { Captcha } from "@/components/security/captcha";

export const metadata: Metadata = { title: "ลืมรหัสผ่าน" };

export default function ForgotPage() {
  return (
    <>
      <div className="stack-sm">
        <h1 className="sc-h1">ลืมรหัสผ่าน</h1>
        <p className="sc-secondary" style={{ margin: 0 }}>กรอกอีเมลที่ใช้สมัคร เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้</p>
      </div>
      <ActionForm action={requestPasswordReset} className="stack" refreshOnSuccess={false}>
        <Field label="อีเมล" htmlFor="email" name="email" required>
          <TextInput id="email" name="email" type="email" autoComplete="email" icon={Mail} required />
        </Field>
        <Captcha />
        <FormMessage />
        <SubmitButton size="lg" block pendingText="กำลังส่ง">ส่งลิงก์ตั้งรหัสผ่านใหม่</SubmitButton>
      </ActionForm>
      <Link href="/login" style={{ fontSize: 14 }}>กลับไปหน้าเข้าสู่ระบบ</Link>
    </>
  );
}
