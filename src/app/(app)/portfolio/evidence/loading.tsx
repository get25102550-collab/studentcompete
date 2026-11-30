import { PortfolioListSkeleton } from "../portfolio-skeleton";

export default function Loading() {
  return <PortfolioListSkeleton title="หลักฐานพิสูจน์ทักษะ" description="หลักฐานที่แสดงว่าคุณใช้ทักษะนั้นจริง หลักฐานไม่เปลี่ยนระดับที่ประเมินโดยอัตโนมัติ แต่ช่วยให้ผู้อื่นเห็นที่มาของทักษะ" active="evidence" formTitle="เพิ่มหลักฐาน" fields={6} />;
}
