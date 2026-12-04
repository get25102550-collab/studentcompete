import type { Metadata, Viewport } from "next";
import { Inter, IBM_Plex_Sans_Thai, JetBrains_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import "../styles/ds/night.css";
import "../styles/ds/palette.css";
import "../styles/ds/flat-motion.css";
import { NavProgress } from "@/components/shell/nav-progress";
import { RevealOnScroll } from "@/components/motion/reveal";
import { Translator } from "@/components/i18n/translator";
import { LOCALE_BOOT_SCRIPT } from "@/lib/i18n/locale";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { PUBLIC_BASE_URL } from "@/lib/env";
import { DEFAULT_OG_IMAGE, SITE_NAME } from "@/lib/seo";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const plexThai = IBM_Plex_Sans_Thai({ subsets: ["thai", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-plex-thai", display: "swap" });
// Mono is only used for small numbers and code blocks, mostly below the fold, so it is
// not preloaded: every page used to fetch it at high priority next to the main fonts.
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap", weight: ["400", "500", "600"], preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_BASE_URL),
  title: { default: "StudentCompete รวมงานแข่งขันสำหรับนักเรียน นักศึกษา", template: "%s | StudentCompete" },
  description: "รวมงานแข่งขันสำหรับนักเรียนมัธยมและนักศึกษามหาวิทยาลัย ทั้ง AI เขียนโปรแกรม นวัตกรรม วิทยาศาสตร์ ธุรกิจ พร้อมประเมินทักษะ หาทีม และสร้างพอร์ตโฟลิโอฟรี",
  applicationName: SITE_NAME,
  keywords: ["รวมงานแข่ง", "รวมงานแข่งขัน", "งานแข่งขัน", "การแข่งขันนักเรียน", "การแข่งขันนักศึกษา", "งานแข่ง ม.ปลาย", "แข่งขันเขียนโปรแกรม", "hackathon", "StudentCompete"],
  openGraph: { type: "website", siteName: SITE_NAME, locale: "th_TH", images: [DEFAULT_OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [DEFAULT_OG_IMAGE.url] },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#0F171D" }, { media: "(prefers-color-scheme: dark)", color: "#0F171D" }], width: "device-width", initialScale: 1, colorScheme: "light dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th" suppressHydrationWarning className={`${inter.variable} ${plexThai.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOCALE_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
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
