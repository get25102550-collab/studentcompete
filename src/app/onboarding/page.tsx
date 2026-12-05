import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { ExtraTranslations } from "@/components/i18n/translator";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { GraduationCap, School, UserRound, Users, Shuffle } from "@/components/ui/icons";
import { getMyProfile, requireUser } from "@/lib/auth";
import { Wordmark } from "@/components/ui/core";
import { StepIndicator } from "@/components/onboarding/step-indicator";
import { ActionForm, CardChoice, ChipGroup, Field, FormMessage, SubmitButton, TextInput, Textarea } from "@/components/ui/forms";
import { INTERESTS } from "@/lib/options";
import { getOptionLists } from "@/lib/catalog/options";
import { InstitutionPicker } from "@/components/onboarding/institution-picker";
import { YearSelect } from "@/components/onboarding/year-select";
import { saveStep1, saveStep2, saveStep3 } from "./actions";
import { missingProfileFields } from "@/lib/profile-complete";
import { REAL_NAME_MESSAGE } from "@/lib/real-name";

export const metadata: Metadata = { title: "เริ่มต้นใช้งาน" };
const STEPS = ["ข้อมูลพื้นฐาน", "ความสนใจและเป้าหมาย", "ความชอบด้านการแข่งขัน"];

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  await requireUser();
  const p = await getMyProfile();
  const lists = await getOptionLists();
  if (!p) redirect("/setup?reason=profile");
  // Accounts that finished onboarding before the stricter rules come back here
  // only to fix step 1 (real name and required fields).
  const fixing = !!p.onboarding_completed_at;
  if (fixing && missingProfileFields(p).length === 0) redirect("/dashboard");
  const sp = await searchParams;
  const maxStep = fixing ? 1 : Math.min(p.onboarding_step, 3);
  const step = Math.min(Math.max(Number(sp.step) || maxStep, 1), maxStep);
  const badName = missingProfileFields(p).includes("full_name") && !!p.full_name;

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <ExtraTranslations pairs={lists.en} />
      <header className="sc-topnav"><Wordmark size={18} /><span className="sc-topnav__actions sc-body-sm sc-muted"><span className="hide-mobile">บันทึกความคืบหน้าอัตโนมัติทุกขั้น</span><LanguageSwitch compact /></span></header>
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px 64px", display: "flex", flexDirection: "column", gap: 24 }}>
        {fixing ? (
          <div className="sc-card" style={{ gap: 8 }} role="status">
            <h1 className="sc-h3" style={{ margin: 0 }}>กรอกข้อมูลให้ครบอีกนิดก่อนใช้งานต่อ</h1>
            <p className="sc-secondary" style={{ margin: 0 }}>เราปรับให้ทุกบัญชีใช้ชื่อจริงและข้อมูลการศึกษาครบถ้วน เพื่อให้เพื่อนร่วมทีมและผู้จัดการแข่งขันรู้ว่าคุณคือใคร</p>
            {badName && <p className="sc-body-sm" style={{ margin: 0 }}>{REAL_NAME_MESSAGE}</p>}
          </div>
        ) : <StepIndicator steps={STEPS} current={step - 1} />}
        <section className="sc-card" style={{ gap: 24 }} data-pop key={step}>
          {step === 1 && (
            <ActionForm action={saveStep1} className="stack" refreshOnSuccess={false}>
              <div className="stack-sm"><h1 className="sc-h2">ข้อมูลพื้นฐาน</h1><p className="sc-secondary" style={{ margin: 0 }}>ใช้ปรับคำแนะนำให้เหมาะกับระดับการศึกษาของคุณ</p></div>
              <Field label="ชื่อ-นามสกุล (ภาษาไทย)" htmlFor="full_name" name="full_name" required hint="ชื่อจริงและนามสกุลจริง ไม่ต้องใส่คำนำหน้า ชื่อเล่นตั้งได้ภายหลังที่ “ชื่อผู้ใช้” ในหน้าโปรไฟล์">
                <TextInput id="full_name" name="full_name" defaultValue={p.full_name ?? ""} icon={UserRound} maxLength={120} placeholder="สมชาย ใจดี" />
              </Field>
              <Field label="ชื่อ-นามสกุล (ภาษาอังกฤษ)" htmlFor="full_name_en" name="full_name_en" required hint="ใช้สร้างลิงก์พอร์ตโฟลิโอของคุณ เช่น Somchai Jaidee จะได้ลิงก์ somchai-j">
                <TextInput id="full_name_en" name="full_name_en" defaultValue={p.full_name_en ?? ""} lang="en" icon={UserRound} maxLength={120} placeholder="Somchai Jaidee" />
              </Field>
              <Field label="ระดับการศึกษา" name="education_level" required>
                <CardChoice name="education_level" defaultValue={p.education_level ?? undefined} options={[
                  { value: "high_school", title: "นักเรียนมัธยม", description: "ม.1–ม.6 หรือเทียบเท่า", icon: School },
                  { value: "university", title: "นักศึกษามหาวิทยาลัย", description: "ปริญญาตรีขึ้นไป", icon: GraduationCap },
                ]} />
              </Field>
              <Field label="โรงเรียน / มหาวิทยาลัย" htmlFor="institution" name="institution" required hint="พิมพ์บางส่วนของชื่อ แล้วเลือกจากรายการ ช่วยให้จับคู่เพื่อนจากสถาบันเดียวกันได้ตรง">
                <InstitutionPicker defaultValue={p.institution} />
              </Field>
              <div className="form-grid">
                <Field label="คณะ / สาขา / แผนการเรียน" htmlFor="faculty" name="faculty" optional>
                  <TextInput id="faculty" name="faculty" defaultValue={p.faculty ?? ""} maxLength={160} placeholder="เช่น วิทย์-คณิต, วิศวกรรมคอมพิวเตอร์" />
                </Field>
                <Field label="ชั้นปีปัจจุบัน" htmlFor="academic_year" name="academic_year" required>
                  <YearSelect defaultLevel={p.education_level} defaultYear={p.academic_year} />
                </Field>
              </div>
              <FormMessage />
              <div className="row" style={{ justifyContent: "flex-end" }}><SubmitButton iconRight={undefined}>{fixing ? "บันทึก" : "ถัดไป"}</SubmitButton></div>
            </ActionForm>
          )}
          {step === 2 && (
            <ActionForm action={saveStep2} className="stack" refreshOnSuccess={false}>
              <div className="stack-sm"><h1 className="sc-h2">ความสนใจและเป้าหมาย</h1><p className="sc-secondary" style={{ margin: 0 }}>เลือกเท่าที่ตรงกับคุณ แก้ไขภายหลังได้เสมอ</p></div>
              <Field label="สิ่งที่สนใจ" name="interests" required><ChipGroup name="interests" label="ความสนใจ" options={INTERESTS} defaultValue={p.interests} max={12} allowCustom /></Field>
              <Field label="ทักษะที่อยากพัฒนา" name="skills_to_develop" optional><ChipGroup name="skills_to_develop" label="ทักษะที่อยากพัฒนา" options={lists.skillGoals} defaultValue={p.skills_to_develop} max={12} allowCustom /></Field>
              <Field label="เป้าหมายการเรียนรู้ของคุณ" htmlFor="learning_goals" name="learning_goals" optional>
                <Textarea id="learning_goals" name="learning_goals" defaultValue={p.learning_goals ?? ""} maxLength={600} rows={3} placeholder="เช่น อยากทำโปรเจกต์วิเคราะห์ข้อมูลให้ได้ภายในเทอมนี้" />
              </Field>
              <Field label="อาชีพหรือสายที่สนใจ" name="career_interests" optional><ChipGroup name="career_interests" label="อาชีพที่สนใจ" options={lists.careers} defaultValue={p.career_interests} max={8} /></Field>
              <FormMessage />
              <div className="row" style={{ justifyContent: "space-between" }}>
                <Link href="/onboarding?step=1" className="sc-btn sc-btn--ghost">ย้อนกลับ</Link>
                <SubmitButton>ถัดไป</SubmitButton>
              </div>
            </ActionForm>
          )}
          {step === 3 && (
            <ActionForm action={saveStep3} className="stack" refreshOnSuccess={false}>
              <div className="stack-sm"><h1 className="sc-h2">ความชอบด้านการแข่งขัน</h1><p className="sc-secondary" style={{ margin: 0 }}>ใช้จับคู่การแข่งขันและทีมที่เหมาะกับคุณ</p></div>
              <Field label="หมวดการแข่งขันที่สนใจ" name="competition_categories" optional><ChipGroup name="competition_categories" label="หมวดการแข่งขัน" options={lists.compCategories} defaultValue={p.competition_categories} max={10} /></Field>
              <Field label="รูปแบบการจัดที่สะดวก" name="competition_formats" optional>
                <CardChoice name="competition_formats" multi columns={3} defaultValue={p.competition_formats} options={[
                  { value: "online", title: "ออนไลน์" }, { value: "onsite", title: "ออนไซต์" }, { value: "hybrid", title: "ไฮบริด" },
                ]} />
              </Field>
              <Field label="แข่งเดี่ยวหรือเป็นทีม" name="team_preference" required>
                <CardChoice name="team_preference" columns={3} defaultValue={p.team_preference ?? undefined} options={[
                  { value: "individual", title: "แข่งเดี่ยว", icon: UserRound }, { value: "team", title: "แข่งเป็นทีม", icon: Users }, { value: "either", title: "ได้ทั้งสองแบบ", icon: Shuffle },
                ]} />
              </Field>
              <Field label="ประสบการณ์การแข่งขัน" name="experience_level" required>
                <CardChoice name="experience_level" columns={3} defaultValue={p.experience_level ?? undefined} options={[
                  { value: "none", title: "ยังไม่เคยแข่ง" }, { value: "some", title: "เคยแข่ง 1–3 ครั้ง" }, { value: "experienced", title: "แข่งมาแล้วหลายครั้ง" },
                ]} />
              </Field>
              <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ทักษะ โครงงาน รางวัล และผลการประเมิน เพิ่มภายหลังได้ ไม่ต้องกรอกตอนนี้</p>
              <FormMessage />
              <div className="row" style={{ justifyContent: "space-between" }}>
                <Link href="/onboarding?step=2" className="sc-btn sc-btn--ghost">ย้อนกลับ</Link>
                <SubmitButton pendingText="กำลังบันทึก">เริ่มใช้งาน</SubmitButton>
              </div>
            </ActionForm>
          )}
        </section>
      </main>
    </div>
  );
}
