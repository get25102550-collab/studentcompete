import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import { Landing } from "@/components/landing/landing";

export const metadata: Metadata = {
  title: "StudentCompete · ศักยภาพของคุณมีค่ามากกว่าคะแนน",
  description: "แพลตฟอร์มประเมินทักษะ วางเส้นทางการเรียนรู้ ค้นหาการแข่งขัน หาทีม และสร้าง portfolio ที่มีหลักฐานรองรับ สำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย",
};

export default async function Home() {
  const user = await getSessionUser();
  return <Landing signedIn={!!user} />;
}
