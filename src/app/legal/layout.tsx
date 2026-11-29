import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { Wordmark } from "@/components/ui/core";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <header className="sc-topnav"><Link href="/" aria-label="StudentCompete หน้าแรก"><Wordmark size={18} /></Link><span className="sc-topnav__actions"><LanguageSwitch compact /></span></header>
      <main className="legal" style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px 64px" }}>{children}</main>
    </div>
  );
}
