import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { ExtraTranslations } from "@/components/i18n/translator";
import { Wordmark } from "@/components/ui/core";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { getCatalog } from "@/lib/data/skills";
import { getOptionLists } from "@/lib/catalog/options";
import { ExploreBeacon } from "@/components/analytics/explore-beacon";

/** Public competition browsing: no account needed. Everything else stays behind login. */
export default async function ExploreLayout({ children }: { children: React.ReactNode }) {
  const [catalog, lists] = await Promise.all([getCatalog(), getOptionLists()]);
  const names: Record<string, string> = { ...lists.en };
  for (const d of catalog.domains) { names[d.name_th] = d.name_en; for (const s of d.skills) names[s.name_th] = s.name_en; }
  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <ExtraTranslations pairs={names} />
      <ExploreBeacon />
      <header className="sc-topnav">
        <Link href="/" prefetch={false} aria-label="StudentCompete หน้าแรก"><Wordmark size={18} /></Link>
        <span className="sc-topnav__actions">
          <LanguageSwitch compact />
          <ThemeToggle className="sc-btn--sm" />
          <Link href="/signup" className="sc-btn sc-btn--ghost sc-btn--sm hide-mobile" style={{ textDecoration: "none" }}>สมัครใช้งานฟรี</Link>
          <Link href="/login?next=/competitions" className="sc-btn sc-btn--primary sc-btn--sm" style={{ textDecoration: "none" }}>เข้าสู่ระบบ</Link>
        </span>
      </header>
      <main className="app-content" style={{ maxWidth: 1280, margin: "0 auto", width: "100%" }}>{children}</main>
    </div>
  );
}
