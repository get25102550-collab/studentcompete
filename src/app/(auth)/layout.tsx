import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { Wordmark } from "@/components/ui/core";
import { AuthSideArt } from "@/components/landing/auth-art";
import { NeuralField } from "@/components/motion/neural-field";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-wrap">
      <aside className="auth-side sc-night" aria-hidden="true">
        <NeuralField variant="panel" />
        <Wordmark tone="dark" size={22} />
        <AuthSideArt />
        <p style={{ margin: 0, color: "var(--color-text-inverse-muted)", fontSize: 14 }}>เรียนรู้ · ประเมิน · แข่งขัน · เติบโต</p>
      </aside>
      <main className="auth-main">
        <Link href="/" className="auth-mobile-brand" aria-label="หน้าแรก StudentCompete"><Wordmark size={20} /></Link>
        <div className="auth-lang"><LanguageSwitch /></div>
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
