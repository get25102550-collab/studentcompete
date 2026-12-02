import { NeuralField } from "@/components/motion/neural-field";
import type { ReactNode } from "react";

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <div className="sc-page" style={{ maxWidth: narrow ? 880 : "var(--layout-content-max)", margin: "0 auto", display: "flex", flexDirection: "column", gap: 24 }}>{children}</div>;
}

export function PageHeader({ title, description, actions, meta, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; meta?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="sc-pagehead" style={{ display: "flex", flexDirection: "column", gap: 12 }} data-reveal>
      {/* Shown only where the first page header is a night band (public pages and the app). Shares one network with the app sidebar. */}
      <NeuralField variant="band" shared className="neural-field--pagehead" />
      <div className="sc-pagehead-row">
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0, maxWidth: 760 }}>
          {eyebrow && <span className="sc-overline">{eyebrow}</span>}
          <h1 className="sc-h1" style={{ textWrap: "pretty" }}>{title}</h1>
          {description && <p className="sc-body" style={{ margin: 0, color: "var(--color-text-secondary)" }}>{description}</p>}
          {meta}
        </div>
        {actions && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div>}
      </div>
    </header>
  );
}

export function Grid({ min = 260, gap = 16, children, style }: { min?: number; gap?: number; children: ReactNode; style?: React.CSSProperties }) {
  return <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill,minmax(min(${min}px,100%),1fr))`, gap, ...style }} data-stagger>{children}</div>;
}

export function TwoCol({ children, side = 360 }: { children: ReactNode; side?: number }) {
  return <div className="sc-twocol" style={{ ["--side" as string]: side + "px" }}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <h2 className="sc-h3">{children}</h2>
      {action}
    </div>
  );
}
