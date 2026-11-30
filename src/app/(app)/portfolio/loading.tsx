import { Sparkles } from "@/components/ui/icons";
import { LinkButton, LinkTabs } from "@/components/ui/core";
import { TwoCol } from "@/components/ui/page";
import { PORTFOLIO_TABS } from "@/lib/data/portfolio";
import { CardSkeleton, ListRowsSkeleton, PageSkeleton, SkelButton, SkelText, StatCardSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <PageSkeleton title="Portfolio" description="รวบรวมโครงงาน แข่งขัน สอบแข่งขัน ใบประกาศ และหลักฐานพิสูจน์ทักษะที่ตรวจสอบได้"
      actions={<><LinkButton href="/portfolio/import" variant="outline" icon={Sparkles}>อัปโหลดไฟล์พอร์ตโฟลิโอ</LinkButton><SkelButton width={170} /></>}>
      <LinkTabs tabs={PORTFOLIO_TABS} active="overview" />
      <div className="sc-alert" style={{ borderColor: "var(--color-border)" }} aria-hidden="true">
        <div style={{ flex: 1 }}><SkelText cls="" width="35%" style={{ lineHeight: "22px" }} /><SkelText cls="" width="80%" style={{ lineHeight: "22px" }} /></div>
      </div>
      <div className="grid-3">
        {["โครงงาน", "แข่งขัน", "สอบแข่งขัน", "ใบประกาศ", "หลักฐานพิสูจน์ทักษะ", "ทักษะที่ประเมินแล้ว"].map((l) => <StatCardSkeleton key={l} label={l} />)}
      </div>
      <TwoCol>
        <CardSkeleton title="ประวัติการประเมิน" subtitle="บันทึกถาวร แก้ไขย้อนหลังไม่ได้"><ListRowsSkeleton rows={4} trailing="badge" /></CardSkeleton>
        <CardSkeleton title="โปรไฟล์ที่แสดง">
          <div className="person-row">
            <span className="sc-skel" style={{ width: 48, height: 48, borderRadius: 999, flex: "none" }} />
            <div style={{ flex: 1 }}><SkelText cls="sc-body" width="60%" /><SkelText cls="sc-body-sm" width="80%" /></div>
          </div>
        </CardSkeleton>
      </TwoCol>
    </PageSkeleton>
  );
}
