import { ExtraTranslations } from "@/components/i18n/translator";
import { SiteFooter, SiteHeader } from "@/components/shell/site-chrome";
import { getCatalog } from "@/lib/data/skills";
import { getOptionLists } from "@/lib/catalog/options";
import { englishTitlePairsForLocale } from "@/lib/data/english-content";
import { rewritePairsForLocale } from "@/lib/thai-rewrite/english";
import { ExploreBeacon } from "@/components/analytics/explore-beacon";

/** Public competition browsing: no account needed. Everything else stays behind login. */
export default async function ExploreLayout({ children }: { children: React.ReactNode }) {
  const [catalog, lists, titlePairs, reworded] = await Promise.all([getCatalog(), getOptionLists(), englishTitlePairsForLocale(), rewritePairsForLocale()]);
  const names: Record<string, string> = { ...lists.en };
  for (const d of catalog.domains) { names[d.name_th] = d.name_en; for (const s of d.skills) names[s.name_th] = s.name_en; }
  // English titles admins wrote for competitions and camps (English mode only).
  Object.assign(names, reworded, titlePairs);
  return (
    <div className="pub-shell" style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <ExtraTranslations pairs={names} />
      <ExploreBeacon />
      <SiteHeader loginNext="/competitions" />
      <main className="app-content pub-main" style={{ maxWidth: 1280, margin: "0 auto", width: "100%" }}>{children}</main>
      <SiteFooter />
    </div>
  );
}
