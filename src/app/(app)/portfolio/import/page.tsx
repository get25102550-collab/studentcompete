import type { Metadata } from "next";
import { requireOnboardedUser } from "@/lib/auth";
import { getCatalog } from "@/lib/data/skills";
import { PORTFOLIO_TABS } from "@/lib/data/portfolio";
import { aiConfigured } from "@/lib/ai/gemini";
import { LinkTabs } from "@/components/ui/core";
import { Alert } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import { AiBadge } from "@/components/ai/ai-notice";
import { ImportWizard } from "@/components/portfolio/import-wizard";

export const metadata: Metadata = { title: "นำเข้าจากไฟล์ · พอร์ตโฟลิโอ" };
// Reading a long PDF can take Gemini close to a minute.
export const maxDuration = 120;

export default async function ImportPortfolio() {
  await requireOnboardedUser();
  const catalog = await getCatalog();
  return (
    <Page>
      <PageHeader title="นำเข้าพอร์ตโฟลิโอจากไฟล์" eyebrow={<AiBadge>AI ช่วยกรอก</AiBadge>}
        description="อัปโหลดไฟล์พอร์ตโฟลิโอที่มีอยู่แล้ว AI จะอ่านและแยกเป็นโครงการ ประวัติการแข่งขัน ความสำเร็จ ใบประกาศ และหลักฐานทักษะ คุณตรวจสอบและแก้ไขได้ทุกช่องก่อนบันทึก" />
      <LinkTabs tabs={PORTFOLIO_TABS} active="import" />
      {!aiConfigured() && <Alert tone="warning" title="ยังใช้ AI ไม่ได้">ระบบยังไม่ได้ตั้งค่า AI เพิ่มรายการเองได้ที่แต่ละหมวด</Alert>}
      <ImportWizard skills={catalog.skills.map((s) => ({ id: s.id, name_th: s.name_th }))} />
    </Page>
  );
}
