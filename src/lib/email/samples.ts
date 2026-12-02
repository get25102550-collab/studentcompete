/**
 * Example content for previewing the four emails (admin page and screenshots).
 * Clearly fictional; never sent to students.
 */
import { announcementEmail, digestEmail, invitationEmail, reminderEmail, type EmailKind, type Rendered } from "./templates";

export function sampleEmails(siteUrl: string, name = "มายด์"): Record<EmailKind, Rendered> {
  const c = { name, siteUrl, prefsUrl: `${siteUrl}/email/preferences?t=example`, unsubscribeUrl: `${siteUrl}/email/preferences?t=example&off=x` };
  const L = ["high_school", "university"] as ("high_school" | "university")[];
  return {
    announcement: announcementEmail({
      ...c, subject: "StudentCompete เพิ่มหมวดค่ายวิชาการแล้ว",
      body: "ตอนนี้คุณค้นหาค่ายวิชาการจากมหาวิทยาลัยต่าง ๆ ได้ในเมนู “ค่ายวิชาการ”\n\nกดบันทึกค่ายที่สนใจไว้ ระบบจะเตือนก่อนวันปิดรับสมัคร",
      linkUrl: `${siteUrl}/camps`, linkLabel: "ดูค่ายวิชาการ",
    }),
    daily_digest: digestEmail({
      ...c,
      competitions: [
        { item: { id: "00000000-0000-0000-0000-000000000001", title: "(ตัวอย่าง) Data Science Challenge 2027", organizer: "มหาวิทยาลัยตัวอย่าง", category: "Data & AI", deadline: "2027-01-31", eligibility_levels: L, min_year: null, max_year: null, skill_ids: [] }, reason: "หมวดข้อมูลและ AI" },
        { item: { id: "00000000-0000-0000-0000-000000000002", title: "(ตัวอย่าง) Young Coder Hackathon", organizer: "ชมรมตัวอย่าง", category: "Programming", deadline: "2027-02-14", eligibility_levels: L, min_year: null, max_year: null, skill_ids: [] }, reason: "เขียนโปรแกรม" },
      ],
      camps: [
        { item: { id: "00000000-0000-0000-0000-000000000003", title: "(ตัวอย่าง) ค่าย AI สำหรับนักเรียนมัธยมปลาย", organizer: "คณะวิศวกรรมศาสตร์ ตัวอย่าง", category: "คอมพิวเตอร์และ AI", deadline: "2027-01-15", starts_on: "2027-03-20", eligibility_levels: ["high_school"], min_year: 4, max_year: 6, fee: 0 }, reason: "ปัญญาประดิษฐ์" },
      ],
      teams: [
        { item: { id: "00000000-0000-0000-0000-000000000004", name: "(ตัวอย่าง) ทีม Pine Data", owner_id: "", member_ids: [], competition: { title: "Data Science Challenge 2027", category: "Data & AI", eligibility_levels: L, min_year: null, max_year: null }, open_skill_ids: [], open_positions: ["นักวิเคราะห์ข้อมูล", "นักออกแบบ UX"] }, reason: "หมวดข้อมูลและ AI" },
      ],
    }),
    team_invitation: invitationEmail({
      ...c, inviter: "(ตัวอย่าง) ภูมิ", team: "Pine Data", competition: "Data Science Challenge 2027", position: "นักวิเคราะห์ข้อมูล",
      message: "เห็นว่าสนใจ Data & AI เหมือนกัน อยากชวนมาแข่งด้วยกันครับ",
    }),
    assessment_reminder: reminderEmail({
      ...c, assessedCount: 1,
      skills: [
        { id: 1, name: "การวิเคราะห์ข้อมูล", retake: false, because: "วิทยาการข้อมูล" },
        { id: 2, name: "Python", retake: true, because: "เขียนโปรแกรม" },
        { id: 3, name: "การออกแบบ UX/UI", retake: false, because: "ออกแบบ UX/UI" },
      ],
    }),
  };
}
