import { SiteFooter, SiteHeader } from "@/components/shell/site-chrome";

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <SiteHeader />
      <main className="app-content" style={{ maxWidth: 1280, margin: "0 auto", width: "100%" }}>{children}</main>
      <SiteFooter />
    </div>
  );
}
