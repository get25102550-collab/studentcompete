import { Switch } from "@/components/ui/forms";

export type EmailPrefValues = { admin_news: boolean; daily_digest: boolean; team_updates: boolean; assessment_reminder: boolean; saved_competitions?: boolean; referral_invites?: boolean; portfolio_invites?: boolean };

/** The email switches, shared by Settings and the no-login preferences page. */
export function EmailPrefFields({ prefs }: { prefs: EmailPrefValues }) {
  return (
    <>
      <Switch name="admin_news" defaultChecked={prefs.admin_news} label="ประกาศจากทีมงาน"
        description="ข่าวสำคัญ การเปลี่ยนแปลงของระบบ และกิจกรรมใหม่ ส่งเฉพาะเมื่อมีเรื่องแจ้ง" />
      <Switch name="daily_digest" defaultChecked={prefs.daily_digest} label="งานแข่งและค่ายใหม่ที่ตรงกับความสนใจ"
        description="สรุปวันละไม่เกิน 1 ฉบับ ตอนเช้า เฉพาะวันที่มีรายการใหม่ที่ตรงกับความสนใจในโปรไฟล์" />
      <Switch name="team_updates" defaultChecked={prefs.team_updates} label="คำเชิญเข้าทีมและทีมที่หาสมาชิก"
        description="แจ้งทันทีเมื่อมีคนเชิญคุณเข้าทีม และรวมทีมใหม่ที่กำลังหาสมาชิกไว้ในสรุปรายวัน" />
      <Switch name="saved_competitions" defaultChecked={prefs.saved_competitions ?? true} label="งานแข่งที่บันทึกไว้"
        description="ชวนตั้งทีมตอนบ่ายถ้ายังไม่มีทีม (ไม่เกิน 1 ฉบับทุก 10 วัน) และแจ้งทันทีเมื่อมีคนตั้งทีมสำหรับงานนั้น พร้อมคุณสมบัติที่หัวหน้าทีมต้องการ" />
      <Switch name="referral_invites" defaultChecked={prefs.referral_invites ?? true} label="ชวนเพื่อนมาใช้ StudentCompete"
        description="นาน ๆ ครั้ง ไม่เกิน 1 ฉบับทุก 45 วัน พร้อมลิงก์และรหัสแนะนำของคุณ หยุดส่งเมื่อชวนเพื่อนสำเร็จครบ 3 คน" />
      <Switch name="portfolio_invites" defaultChecked={prefs.portfolio_invites ?? true} label="ชวนกรอกและเปิดพอร์ตโฟลิโอสาธารณะ"
        description="ไม่เกิน 1 ฉบับทุก 2 สัปดาห์ เพื่อให้คนเห็นผลงานและชวนคุณเข้าทีม หยุดส่งเมื่อพอร์ตโฟลิโอของคุณเป็นสาธารณะแล้ว" />
      <Switch name="assessment_reminder" defaultChecked={prefs.assessment_reminder} label="ชวนทำแบบประเมินทักษะ"
        description="สัปดาห์ละไม่เกิน 1 ฉบับ ไม่ส่งถ้าสัปดาห์นั้นคุณทำแบบประเมินไปแล้ว" />
    </>
  );
}
