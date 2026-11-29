import type { Metadata } from "next";
import { Landing } from "@/components/landing/landing";

export const metadata: Metadata = {
  title: { absolute: "StudentCompete · ศักยภาพของคุณมีค่ามากกว่าคะแนน" },
  description: "แพลตฟอร์มประเมินทักษะ วางเส้นทางการเรียนรู้ ค้นหาการแข่งขัน หาทีม และสร้าง portfolio ที่มีหลักฐานรองรับ สำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย",
};

export default function Home() {
  return <Landing />;
}
