import { PortfolioListSkeleton } from "../portfolio-skeleton";

export default function Loading() {
  return <PortfolioListSkeleton title="สอบแข่งขัน" description="การสอบแข่งขันที่วัดด้วยข้อสอบ เช่น โอลิมปิกวิชาการ สอบชิงทุน และรางวัลที่ได้" active="achievements" listTitle="รายการ" formTitle="เพิ่มผลสอบแข่งขัน" fields={4} />;
}
