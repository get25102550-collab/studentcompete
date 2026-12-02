import { Switch } from "@/components/ui/forms";

export type EmailPrefValues = { admin_news: boolean; daily_digest: boolean; team_updates: boolean; assessment_reminder: boolean };

/** The four email switches, shared by Settings and the no-login preferences page. */
export function EmailPrefFields({ prefs }: { prefs: EmailPrefValues }) {
  return (
    <>
      <Switch name="admin_news" defaultChecked={prefs.admin_news} label="ประกาศจากทีมงาน"
        description="ข่าวสำคัญ การเปลี่ยนแปลงของระบบ และกิจกรรมใหม่ ส่งเฉพาะเมื่อมีเรื่องแจ้ง" />
      <Switch name="daily_digest" defaultChecked={prefs.daily_digest} label="งานแข่งและค่ายใหม่ที่ตรงกับความสนใจ"
        description="สรุปวันละไม่เกิน 1 ฉบับ ตอนเช้า เฉพาะวันที่มีรายการใหม่ที่ตรงกับความสนใจในโปรไฟล์" />
      <Switch name="team_updates" defaultChecked={prefs.team_updates} label="คำเชิญเข้าทีมและทีมที่หาสมาชิก"
        description="แจ้งทันทีเมื่อมีคนเชิญคุณเข้าทีม และรวมทีมใหม่ที่กำลังหาสมาชิกไว้ในสรุปรายวัน" />
      <Switch name="assessment_reminder" defaultChecked={prefs.assessment_reminder} label="ชวนทำแบบประเมินทักษะ"
        description="สัปดาห์ละไม่เกิน 1 ฉบับ ไม่ส่งถ้าสัปดาห์นั้นคุณทำแบบประเมินไปแล้ว" />
    </>
  );
}
