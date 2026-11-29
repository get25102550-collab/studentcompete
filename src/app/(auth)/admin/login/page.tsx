import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Lock, Mail, ShieldCheck } from "@/components/ui/icons";
import { ActionForm, Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/forms";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/core";
import { getSessionUser, isAdmin } from "@/lib/auth";
import { adminSignIn, signOut } from "../../actions";
import { Captcha } from "@/components/security/captcha";

export const metadata: Metadata = { title: "เข้าสู่ระบบผู้ดูแล", robots: { index: false, follow: false } };

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (user && (await isAdmin())) redirect("/admin");
  return (
    <>
      <div className="stack-sm">
        <div><Badge tone="info" size="sm">สำหรับผู้ดูแลระบบ</Badge></div>
        <h1 className="sc-h1">เข้าสู่ระบบผู้ดูแล</h1>
        <p className="sc-secondary" style={{ margin: 0 }}>จัดการข้อมูลการแข่งขันและตรวจงานปฏิบัติจริง ถ้าคุณเป็นนักเรียน <Link href="/login">เข้าสู่ระบบที่นี่</Link></p>
      </div>
      {user ? (
        <Alert tone="warning" title="บัญชีที่เข้าสู่ระบบอยู่ไม่มีสิทธิ์ผู้ดูแล">
          <p style={{ margin: "0 0 8px" }}>ออกจากระบบก่อน แล้วเข้าสู่ระบบด้วยบัญชีผู้ดูแล</p>
          <form action={signOut}><SubmitButton size="sm" variant="outline">ออกจากระบบ</SubmitButton></form>
        </Alert>
      ) : (
        <ActionForm action={adminSignIn} className="stack" refreshOnSuccess={false}>
          <input type="hidden" name="next" value={sp.next ?? ""} />
          <Field label="อีเมลผู้ดูแล" htmlFor="email" name="email" required>
            <TextInput id="email" name="email" type="email" autoComplete="email" icon={Mail} required />
          </Field>
          <Field label="รหัสผ่าน" htmlFor="password" name="password" required>
            <TextInput id="password" name="password" type="password" autoComplete="current-password" icon={Lock} required />
          </Field>
          <Captcha />
          <FormMessage />
          <SubmitButton size="lg" block icon={ShieldCheck} pendingText="กำลังตรวจสอบสิทธิ์">เข้าสู่ระบบผู้ดูแล</SubmitButton>
          <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>สิทธิ์ผู้ดูแลกำหนดโดยเจ้าของระบบเท่านั้น สมัครเองไม่ได้</p>
        </ActionForm>
      )}
    </>
  );
}
