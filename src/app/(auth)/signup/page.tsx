import Link from "next/link";
import type { Metadata } from "next";
import { Lock, Mail, UserRound } from "@/components/ui/icons";
import { ActionForm, Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/forms";
import { signUp } from "../actions";
import { Captcha } from "@/components/security/captcha";
import { ReferralCodeField } from "@/components/referral/referral-code-field";
import { normalizeReferralCode } from "@/lib/referral";

export const metadata: Metadata = { title: "สมัครใช้งาน" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ref = normalizeReferralCode(Array.isArray(sp.ref) ? sp.ref[0] : sp.ref)?.slice(0, 40) ?? null;
  return (
    <>
      <div className="stack-sm">
        <h1 className="sc-h1">สร้างบัญชี StudentCompete</h1>
        <p className="sc-secondary" style={{ margin: 0 }}>ใช้งานฟรี และเราไม่ขายข้อมูลของคุณ · มีบัญชีแล้ว? <Link href="/login">เข้าสู่ระบบ</Link></p>
      </div>
      <ActionForm action={signUp} className="stack" refreshOnSuccess={false}>
        <Field label="ชื่อ-นามสกุล (ภาษาไทย)" htmlFor="full_name" name="full_name" required hint="ชื่อจริงและนามสกุลจริง ไม่ต้องใส่คำนำหน้า ชื่อเล่นตั้งได้ภายหลังที่ “ชื่อผู้ใช้” ในหน้าโปรไฟล์">
          <TextInput id="full_name" name="full_name" autoComplete="name" icon={UserRound} maxLength={120} placeholder="สมชาย ใจดี" required />
        </Field>
        <Field label="ชื่อ-นามสกุล (ภาษาอังกฤษ)" htmlFor="full_name_en" name="full_name_en" required hint="ใช้สร้างลิงก์พอร์ตโฟลิโอของคุณ เช่น Somchai Jaidee จะได้ลิงก์ somchai-j">
          <TextInput id="full_name_en" name="full_name_en" autoComplete="off" lang="en" icon={UserRound} maxLength={120} placeholder="Somchai Jaidee" required />
        </Field>
        <Field label="อีเมล" htmlFor="email" name="email" required>
          <TextInput id="email" name="email" type="email" autoComplete="email" icon={Mail} placeholder="name@school.ac.th" required />
        </Field>
        <Field label="รหัสผ่าน" htmlFor="password" name="password" required hint="อย่างน้อย 8 ตัวอักษร มีทั้งตัวอักษรและตัวเลข">
          <TextInput id="password" name="password" type="password" autoComplete="new-password" icon={Lock} minLength={8} required />
        </Field>
        <ReferralCodeField initial={ref} />
        <Field name="accept">
          <label className="sc-choice">
            <input type="checkbox" name="accept" required />
            <span>ฉันยอมรับ <Link href="/legal/terms" target="_blank">ข้อกำหนดการใช้งาน</Link> และ <Link href="/legal/privacy" target="_blank">นโยบายความเป็นส่วนตัว</Link></span>
          </label>
        </Field>
        <Captcha />
        <FormMessage />
        <SubmitButton size="lg" block pendingText="กำลังสร้างบัญชี">สร้างบัญชี</SubmitButton>
        <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ข้อมูลส่วนตัวของคุณเป็นส่วนตัวโดยค่าเริ่มต้น คุณเลือกเองได้ว่าจะเปิดเผยอะไร</p>
      </ActionForm>
    </>
  );
}
