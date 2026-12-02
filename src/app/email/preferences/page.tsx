import Link from "next/link";
import type { Metadata } from "next";
import { BellOff, Save } from "@/components/ui/icons";
import { SiteFooter, SiteHeader } from "@/components/shell/site-chrome";
import { Card } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/forms";
import { EmailPrefFields } from "@/components/email/email-pref-fields";
import { KIND_LABEL } from "@/lib/email/templates";
import { isKind, prefsByToken } from "@/lib/email/preferences";
import { savePrefsByToken, unsubscribeByToken } from "./actions";

export const metadata: Metadata = { title: "ตั้งค่าอีเมล", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Opened from the links at the bottom of every notification email. Works
 * without signing in (the secret token in the link identifies the student).
 * Nothing changes on page load; the student confirms with a button.
 */
export default async function EmailPreferencesPage({ searchParams }: { searchParams: Promise<{ t?: string; off?: string }> }) {
  const { t = "", off } = await searchParams;
  const prefs = await prefsByToken(t);
  return (
    <div className="pub-shell" style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <SiteHeader />
      <main style={{ maxWidth: 620, margin: "0 auto", padding: "32px 16px 64px" }} className="stack">
        <h1 className="sc-h2" style={{ margin: 0 }}>ตั้งค่าอีเมลแจ้งเตือน</h1>
        {!prefs ? (
          <Alert tone="warning" title="ลิงก์นี้ใช้ไม่ได้">
            ลิงก์อาจไม่ครบหรือบัญชีถูกลบไปแล้ว <Link href="/settings#email">เข้าสู่ระบบแล้วไปที่หน้าตั้งค่า</Link> เพื่อเปลี่ยนการรับอีเมล
          </Alert>
        ) : (
          <>
            {isKind(off) && (
              <Card title={`เลิกรับ “${KIND_LABEL[off]}”?`} subtitle="กดยืนยันแล้วเราจะหยุดส่งอีเมลประเภทนี้ทันที">
                <ActionForm action={unsubscribeByToken} className="stack">
                  <input type="hidden" name="t" value={t} />
                  <input type="hidden" name="kind" value={off} />
                  <FormMessage />
                  <div><SubmitButton icon={BellOff} variant="outline">ยืนยันเลิกรับ</SubmitButton></div>
                </ActionForm>
              </Card>
            )}
            <Card title="เลือกอีเมลที่อยากได้รับ" subtitle="อีเมลยืนยันการสมัครและรีเซ็ตรหัสผ่านจะส่งเสมอ">
              <ActionForm action={savePrefsByToken} className="stack">
                <input type="hidden" name="t" value={t} />
                <EmailPrefFields prefs={prefs} />
                <FormMessage />
                <div><SubmitButton icon={Save}>บันทึก</SubmitButton></div>
              </ActionForm>
            </Card>
            <ActionForm action={unsubscribeByToken}>
              <input type="hidden" name="t" value={t} />
              <input type="hidden" name="kind" value="all" />
              <FormMessage />
              <SubmitButton variant="ghost" size="sm">เลิกรับอีเมลแจ้งเตือนทั้งหมด</SubmitButton>
            </ActionForm>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
