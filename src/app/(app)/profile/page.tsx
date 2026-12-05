import type { Metadata } from "next";
import { AtSign, GraduationCap, School, Shuffle, Trash2, Upload, UserRound, Users } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { INTERESTS } from "@/lib/options";
import { getOptionLists } from "@/lib/catalog/options";
import { Avatar, Card } from "@/components/ui/core";
import { ActionForm, FileInput, CardChoice, ChipGroup, ConfirmSubmit, Field, FormMessage, SubmitButton, Switch, TextInput, Textarea } from "@/components/ui/forms";
import { Page, PageHeader, TwoCol } from "@/components/ui/page";
import { InstitutionPicker } from "@/components/onboarding/institution-picker";
import { YearSelect } from "@/components/onboarding/year-select";
import { removeAvatar, updateProfile, uploadAvatar } from "./actions";
import { hasReferralBadge } from "@/lib/referral-server";
import { ReferralBadge } from "@/components/referral/referral-badge";

export const metadata: Metadata = { title: "โปรไฟล์" };

export default async function ProfilePage() {
  const { user, profile: p } = await requireOnboardedUser();
  const supabase = await createClient();
  const lists = await getOptionLists();
  const [avatar, referralBadge] = await Promise.all([
    p.avatar_path ? supabase.storage.from("avatars").createSignedUrl(p.avatar_path, 600).then((r) => r.data?.signedUrl ?? null) : Promise.resolve(null),
    hasReferralBadge(user.id),
  ]);
  return (
    <Page>
      <PageHeader title="โปรไฟล์" description="ข้อมูลนี้ใช้ปรับคำแนะนำ การจับคู่การแข่งขัน และการจับคู่ทีมให้เหมาะกับคุณ" />
      <TwoCol side={340}>
        <Card>
          <ActionForm action={updateProfile} className="stack">
            <Field label="ชื่อ-นามสกุล (ภาษาไทย)" name="full_name" required hint="ชื่อจริงและนามสกุลจริง ไม่ต้องใส่คำนำหน้า ชื่อเล่นตั้งได้ที่ “ชื่อผู้ใช้” ด้านล่าง"><TextInput name="full_name" defaultValue={p.full_name ?? ""} maxLength={120} /></Field>
            <Field label="ชื่อ-นามสกุล (ภาษาอังกฤษ)" name="full_name_en" required hint={p.public_handle ? `ลิงก์พอร์ตโฟลิโอของคุณคือ /p/${p.public_handle} และจะไม่เปลี่ยนตามชื่อ` : "ใช้สร้างลิงก์พอร์ตโฟลิโอของคุณ เช่น Somchai Jaidee จะได้ลิงก์ somchai-j"}>
              <TextInput name="full_name_en" defaultValue={p.full_name_en ?? ""} lang="en" maxLength={120} placeholder="Somchai Jaidee" />
            </Field>
            <Field label="ชื่อผู้ใช้ (ชื่อเล่น)" name="username" optional hint="3–30 ตัวอักษร ใช้ภาษาไทย อังกฤษ ตัวเลข และ _ . - ได้ ห้ามซ้ำกับคนอื่น">
              <TextInput name="username" defaultValue={p.username ?? ""} icon={AtSign} maxLength={30} placeholder="เช่น mintkung" autoComplete="off" />
            </Field>
            <Switch name="show_username" defaultChecked={!!p.show_username} label="แสดงชื่อผู้ใช้แทนชื่อจริง"
              description="เพื่อนร่วมทีม หน้าหาเพื่อนร่วมทีม การแจ้งเตือน และพอร์ตโฟลิโอสาธารณะจะเห็นชื่อผู้ใช้ของคุณ ไม่เห็นชื่อ-นามสกุลจริง" />
            <Field label="ระดับการศึกษา" name="education_level" required>
              <CardChoice name="education_level" defaultValue={p.education_level ?? undefined} options={[
                { value: "high_school", title: "นักเรียนมัธยม", icon: School }, { value: "university", title: "นักศึกษามหาวิทยาลัย", icon: GraduationCap },
              ]} />
            </Field>
            <Field label="โรงเรียน / มหาวิทยาลัย" htmlFor="institution" name="institution" required hint="พิมพ์บางส่วนของชื่อ แล้วเลือกจากรายการ ช่วยให้จับคู่เพื่อนจากสถาบันเดียวกันได้ตรง"><InstitutionPicker defaultValue={p.institution} /></Field>
            <div className="form-grid">
              <Field label="คณะ / สาขา / แผนการเรียน" name="faculty" optional><TextInput name="faculty" defaultValue={p.faculty ?? ""} maxLength={160} /></Field>
              <Field label="ชั้นปี" htmlFor="academic_year" name="academic_year" required><YearSelect defaultLevel={p.education_level} defaultYear={p.academic_year} /></Field>
            </div>
            <Field label="แนะนำตัว" name="bio" optional hint="แสดงในพอร์ตโฟลิโอสาธารณะถ้าคุณเปิดไว้"><Textarea name="bio" defaultValue={p.bio ?? ""} rows={3} maxLength={600} /></Field>
            <Field label="สิ่งที่สนใจ" name="interests" optional><ChipGroup name="interests" label="ความสนใจ" options={INTERESTS} defaultValue={p.interests} max={12} allowCustom /></Field>
            <Field label="ทักษะที่อยากพัฒนา" name="skills_to_develop" optional><ChipGroup name="skills_to_develop" label="ทักษะที่อยากพัฒนา" options={lists.skillGoals} defaultValue={p.skills_to_develop} max={12} allowCustom /></Field>
            <Field label="เป้าหมายการเรียนรู้" name="learning_goals" optional><Textarea name="learning_goals" defaultValue={p.learning_goals ?? ""} rows={2} maxLength={600} /></Field>
            <Field label="อาชีพหรือสายที่สนใจ" name="career_interests" optional><ChipGroup name="career_interests" label="อาชีพที่สนใจ" options={lists.careers} defaultValue={p.career_interests} max={8} /></Field>
            <Field label="หมวดการแข่งขันที่สนใจ" name="competition_categories" optional><ChipGroup name="competition_categories" label="หมวดการแข่งขัน" options={lists.compCategories} defaultValue={p.competition_categories} max={10} /></Field>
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
            <FormMessage />
            <div><SubmitButton pendingText="กำลังบันทึก">บันทึกโปรไฟล์</SubmitButton></div>
          </ActionForm>
        </Card>
        <div className="stack">
          <Card title="รูปโปรไฟล์">
            <div className="stack-sm" style={{ alignItems: "flex-start" }}>
              <Avatar name={p.full_name} src={avatar} size={88} />
              <ActionForm action={uploadAvatar} resetOnSuccess className="stack-sm" style={{ alignSelf: "stretch", minWidth: 0 }}>
                <Field label="เลือกรูป" name="avatar" hint="JPG, PNG หรือ WebP ไม่เกิน 2 MB"><FileInput name="avatar" accept="image/jpeg,image/png,image/webp" /></Field>
                <FormMessage />
                <div><SubmitButton size="sm" variant="secondary" icon={Upload} pendingText="กำลังอัปโหลด">อัปโหลด</SubmitButton></div>
              </ActionForm>
              {p.avatar_path && <form action={removeAvatar}><ConfirmSubmit variant="ghost" icon={Trash2} title="ลบรูปโปรไฟล์?" confirmLabel="ลบรูป">ลบรูป</ConfirmSubmit></form>}
            </div>
          </Card>
          {referralBadge && (
            <Card title="เหรียญรางวัล">
              <div className="stack-sm">
                <ReferralBadge />
                <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ชวนเพื่อนมาใช้ StudentCompete สำเร็จครบ 3 คน แสดงในพอร์ตโฟลิโอสาธารณะของคุณด้วยถ้าเปิดไว้</p>
              </div>
            </Card>
          )}
          <Card title="บัญชี" variant="muted">
            <p className="sc-body-sm" style={{ margin: 0 }}>อีเมล: <span data-testid="profile-email">{user.email}</span></p>
            <p className="sc-body-sm sc-secondary">เปลี่ยนรหัสผ่านและการตั้งค่าความเป็นส่วนตัวได้ที่หน้าตั้งค่า</p>
            <a href="/settings" className="sc-btn sc-btn--outline sc-btn--sm" style={{ textDecoration: "none", width: "fit-content" }}>ไปที่ตั้งค่า</a>
          </Card>
        </div>
      </TwoCol>
    </Page>
  );
}
