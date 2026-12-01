import type { MetadataRoute } from "next";
import { SITE_NAME } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StudentCompete รวมงานแข่งขันสำหรับนักเรียน นักศึกษา",
    short_name: SITE_NAME,
    description: "รวมงานแข่งขันสำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย พร้อมประเมินทักษะ หาทีม และสร้างพอร์ตโฟลิโอ",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#013B55",
    lang: "th",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
