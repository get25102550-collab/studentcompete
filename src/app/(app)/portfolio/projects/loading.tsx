import { PortfolioListSkeleton } from "../portfolio-skeleton";

export default function Loading() {
  return <PortfolioListSkeleton title="โครงงาน" description="ผลงานที่คุณทำ พร้อมบทบาท ลิงก์ และทักษะที่ใช้" active="projects" formTitle="เพิ่มโครงงาน" fields={7} />;
}
