import type { Metadata, Viewport } from "next";
import { Inter, IBM_Plex_Sans_Thai, JetBrains_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { NavProgress } from "@/components/shell/nav-progress";
import { RevealOnScroll } from "@/components/motion/reveal";
import { Translator } from "@/components/i18n/translator";
import { LOCALE_BOOT_SCRIPT } from "@/lib/i18n/locale";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const plexThai = IBM_Plex_Sans_Thai({ subsets: ["thai", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-plex-thai", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap", weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: "StudentCompete — เรียนรู้ ประเมิน แข่งขัน เติบโต", template: "%s · StudentCompete" },
  description: "แพลตฟอร์มพัฒนาศักยภาพด้วย AI สำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย",
};
export const viewport: Viewport = { themeColor: "#013B55", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th" suppressHydrationWarning className={`${inter.variable} ${plexThai.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOCALE_BOOT_SCRIPT }} />
      </head>
      <body>
        <Translator />
        <Suspense fallback={null}><NavProgress /></Suspense>
        <RevealOnScroll />
        {children}
      </body>
    </html>
  );
}
