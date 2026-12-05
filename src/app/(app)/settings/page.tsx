import { pickPrefs } from "@/lib/email/preferences";
import Link from "next/link";
import type { Metadata } from "next";
import { KeyRound, LogOut, Mail, ShieldCheck, Trash2 } from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/feedback";
import { requireOnboardedUser } from "@/lib/auth";
import { Card } from "@/components/ui/core";
import { ActionForm, Field, FormMessage, SubmitButton, Switch, TextInput } from "@/components/ui/forms";
import { Page, PageHeader } from "@/components/ui/page";
import { signOut } from "@/app/(auth)/actions";
import { changePassword, deleteAccount, updateEmailPrefs, updatePrivacy } from "./actions";
import { EmailPrefFields } from "@/components/email/email-pref-fields";
import { DELETE_CONFIRM_WORD } from "@/lib/accounts-shared";

export const metadata: Metadata = { title: "ตั้งค่า" };

export default async function SettingsPage() {
  const { user, profile: p } = await requireOnboardedUser();
  const supabase = await createClient();
  const [{ data: ownedTeams }, { data: emailPrefs }] = await Promise.all([
    supabase.from("teams").select("id,name").eq("owner_id", user.id),
    // Missing until the email migration is applied; the card is hidden then.
    supabase.from("email_preferences").select("*").eq("user_id", user.id).maybeSingle().then((r) => ({ data: pickPrefs(r.data) })),
  ]);
  return (
    <Page narrow>
      <PageHeader title="ตั้งค่า" description="ความเป็นส่วนตัว อีเมลแจ้งเตือน ความปลอดภัยของบัญชี และการออกจากระบบ" />
      <Card id="privacy" title="ความเป็นส่วนตัว" subtitle="ค่าเริ่มต้นเป็นส่วนตัวทั้งหมด คุณเลือกเองว่าจะเปิดอะไร">
        <ActionForm action={updatePrivacy} className="stack">
          <Switch name="is_discoverable" defaultChecked={p.is_discoverable} label="ให้นักเรียนคนอื่นค้นหาโปรไฟล์ของฉันได้"
            description="แสดงชื่อ สถาบัน ความสนใจ และระดับทักษะที่ประเมินแล้วในหน้า “หาเพื่อนร่วมทีม” และรับคำเชิญเข้าทีมได้" />
          <Switch name="portfolio_public" defaultChecked={p.portfolio_public} label="เปิดพอร์ตโฟลิโอสาธารณะ"
            description="ทุกคนที่มีลิงก์เห็นเฉพาะรายการที่คุณตั้งเป็น “แสดงต่อสาธารณะ” ไม่แสดงอีเมล" />
          <Switch name="show_skills_public" defaultChecked={p.show_skills_public} label="แสดงระดับทักษะ (ที่ประเมินแล้ว และระดับคาดการณ์จากหลักฐาน) ในพอร์ตโฟลิโอสาธารณะ" />
          <Field label="ลิงก์พอร์ตโฟลิโอ" name="public_handle">
            {p.public_handle
              ? <p className="sc-body-sm" style={{ margin: 0, overflowWrap: "anywhere" }}>studentcompete.online/p/<strong data-no-translate data-testid="public-handle">{p.public_handle}</strong> <span className="sc-muted">(สร้างจากชื่อภาษาอังกฤษโดยอัตโนมัติ)</span></p>
              : <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ระบบจะสร้างลิงก์ให้อัตโนมัติจากชื่อภาษาอังกฤษ <Link href="/profile">เพิ่มชื่อภาษาอังกฤษที่หน้าโปรไฟล์</Link></p>}
          </Field>
          <FormMessage />
          <div><SubmitButton icon={ShieldCheck}>บันทึก</SubmitButton></div>
        </ActionForm>
      </Card>
      {emailPrefs && (
        <Card id="email" title="อีเมลแจ้งเตือน" subtitle={`ส่งไปที่ ${user.email ?? ""} · อีเมลยืนยันการสมัครและรีเซ็ตรหัสผ่านจะส่งเสมอ`}>
          <ActionForm action={updateEmailPrefs} className="stack">
            <EmailPrefFields prefs={emailPrefs} />
            <FormMessage />
            <div><SubmitButton icon={Mail}>บันทึก</SubmitButton></div>
          </ActionForm>
        </Card>
      )}
      <Card title="เปลี่ยนรหัสผ่าน">
        <ActionForm action={changePassword} resetOnSuccess className="stack">
          <input type="email" name="email" autoComplete="username" value={user.email ?? ""} readOnly hidden />
          <Field label="รหัสผ่านปัจจุบัน" name="current" required><TextInput name="current" type="password" autoComplete="current-password" /></Field>
          <Field label="รหัสผ่านใหม่" name="password" required hint="อย่างน้อย 8 ตัว มีตัวอักษรและตัวเลข"><TextInput name="password" type="password" autoComplete="new-password" /></Field>
          <Field label="ยืนยันรหัสผ่านใหม่" name="confirm" required><TextInput name="confirm" type="password" autoComplete="new-password" /></Field>
          <FormMessage />
          <div><SubmitButton icon={KeyRound} pendingText="กำลังเปลี่ยน">เปลี่ยนรหัสผ่าน</SubmitButton></div>
        </ActionForm>
      </Card>
      <Card title="ออกจากระบบ" variant="muted">
        <p className="sc-body-sm sc-secondary" style={{ marginTop: 0 }}>เข้าสู่ระบบอยู่ในชื่อ {user.email}</p>
        <form action={signOut}><SubmitButton variant="outline" icon={LogOut}>ออกจากระบบ</SubmitButton></form>
      </Card>
      <Card id="delete" title="ลบบัญชี" subtitle="ลบถาวร กู้คืนไม่ได้">
        <div className="stack">
          <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>
            ระบบจะลบโปรไฟล์ ผลการประเมิน เส้นทางการเรียนรู้ พอร์ตโฟลิโอ ไฟล์ที่อัปโหลด การบันทึกการแข่งขัน และการแจ้งเตือนของคุณทั้งหมด
            งานและไฟล์ที่คุณเคยเพิ่มในพื้นที่ทำงานของทีมคนอื่นจะยังอยู่ แต่จะไม่แสดงชื่อคุณ
          </p>
          {!!ownedTeams?.length && (
            <Alert tone="warning" title={`ทีมที่คุณเป็นหัวหน้า ${ownedTeams.length} ทีมจะถูกลบไปด้วย`}>
              {ownedTeams.map((t) => t.name).join(", ")} ถ้าอยากให้ทีมอยู่ต่อ ให้ลบทีมหรือคุยกับสมาชิกก่อนลบบัญชี
            </Alert>
          )}
          <ActionForm action={deleteAccount} className="stack" refreshOnSuccess={false}>
            <input type="email" name="email" autoComplete="username" value={user.email ?? ""} readOnly hidden />
            <Field label="รหัสผ่านปัจจุบัน" name="password" required><TextInput name="password" type="password" autoComplete="current-password" /></Field>
            <Field label={`พิมพ์ “${DELETE_CONFIRM_WORD}” เพื่อยืนยัน`} name="confirm_text" required>
              <TextInput name="confirm_text" autoComplete="off" placeholder={DELETE_CONFIRM_WORD} />
            </Field>
            <FormMessage />
            <div><SubmitButton variant="destructive" icon={Trash2} pendingText="กำลังลบบัญชี">ลบบัญชีถาวร</SubmitButton></div>
          </ActionForm>
        </div>
      </Card>
      <p className="sc-body-sm sc-muted" style={{ margin: 0, textAlign: "center" }}><Link href="/legal/privacy">นโยบายความเป็นส่วนตัว</Link> · <Link href="/legal/terms">ข้อกำหนดการใช้งาน</Link></p>
    </Page>
  );
}
