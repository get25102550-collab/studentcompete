import type { Metadata } from "next";
import { Lock } from "@/components/ui/icons";
import { ActionForm, Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/forms";
import { Alert } from "@/components/ui/feedback";
import { LinkButton } from "@/components/ui/core";
import { getSessionUser } from "@/lib/auth";
import { updatePassword } from "../actions";

export const metadata: Metadata = { title: "ตั้งรหัสผ่านใหม่" };

export default async function ResetPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <>
        <h1 className="sc-h1">ตั้งรหัสผ่านใหม่</h1>
        <Alert tone="warning" title="ลิงก์หมดอายุหรือไม่ถูกต้อง">ขอลิงก์ใหม่อีกครั้งเพื่อตั้งรหัสผ่าน</Alert>
        <LinkButton href="/forgot-password">ขอลิงก์ใหม่</LinkButton>
      </>
    );
  }
  return (
    <>
      <div className="stack-sm">
        <h1 className="sc-h1">ตั้งรหัสผ่านใหม่</h1>
        <p className="sc-secondary" style={{ margin: 0 }}>สำหรับบัญชี {user.email}</p>
      </div>
      <ActionForm action={updatePassword} className="stack" refreshOnSuccess={false}>
        <Field label="รหัสผ่านใหม่" htmlFor="password" name="password" required hint="อย่างน้อย 8 ตัวอักษร มีทั้งตัวอักษรและตัวเลข">
          <TextInput id="password" name="password" type="password" autoComplete="new-password" icon={Lock} required />
        </Field>
        <Field label="ยืนยันรหัสผ่าน" htmlFor="confirm" name="confirm" required>
          <TextInput id="confirm" name="confirm" type="password" autoComplete="new-password" icon={Lock} required />
        </Field>
        <FormMessage />
        <SubmitButton size="lg" block>บันทึกรหัสผ่าน</SubmitButton>
      </ActionForm>
    </>
  );
}
