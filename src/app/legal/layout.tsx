import { SiteFooter, SiteHeader } from "@/components/shell/site-chrome";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pub-shell" style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <SiteHeader />
      <main className="legal" style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px 64px" }}>{children}</main>
      <SiteFooter />
    </div>
  );
}
