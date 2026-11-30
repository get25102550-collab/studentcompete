import type { ReactNode } from "react";
import { Skeleton } from "./feedback";

/*
 * Page-shaped loading skeletons. Every piece reuses the real component's
 * classes (sc-card, sc-comp, sc-h1 …) so boxes, padding and line heights are
 * the same as the content that replaces them, and nothing shifts on swap.
 * Text that is known up front (static page titles) is rendered as real text.
 * Body-text placeholders render as <p>, because Thai pages give paragraphs a
 * taller line height (:lang(th) p) and the placeholder must match it.
 */

type W = number | string;

/** One or more lines of placeholder text that take exactly the line height of `cls`. */
export function SkelText({ cls = "sc-body", width = "100%", lines = 1, last = "60%", style }: { cls?: string; width?: W; lines?: number; last?: W; style?: React.CSSProperties }) {
  const Tag = /^(sc-body|sc-card__sub|sc-comp__org)/.test(cls) ? "p" : "div";
  return (
    <>
      {Array.from({ length: lines }, (_, i) => (
        <Tag key={i} className={cls} style={{ margin: 0, ...style }}>
          <span className="sc-skel sc-skel--text" style={{ width: lines > 1 && i === lines - 1 ? last : width }} />
        </Tag>
      ))}
    </>
  );
}

export function SkelButton({ size = "md", width = 120 }: { size?: "sm" | "md"; width?: W }) {
  return <span className="sc-skel" aria-hidden="true" style={{ display: "inline-block", flex: "none", width, height: size === "sm" ? 32 : 40, borderRadius: "var(--radius-control)" }} />;
}

export function SkelBadge({ width = 72 }: { width?: W }) {
  return <span className="sc-skel" aria-hidden="true" style={{ display: "inline-block", flex: "none", width, height: 24, borderRadius: "var(--radius-sm)" }} />;
}

/** Same box as <Page>, marked busy for assistive tech, with the same header structure as <PageHeader>. */
export function PageSkeleton({ narrow, title, description, eyebrow, meta, actions, children }: {
  narrow?: boolean;
  /** Real title text, or the placeholder width. */
  title?: string | number;
  /** Real description text, or the number of placeholder lines. */
  description?: string | number;
  eyebrow?: boolean;
  meta?: ReactNode;
  /** Real (static) buttons, or how many placeholder buttons. */
  actions?: ReactNode | number;
  children?: ReactNode;
}) {
  return (
    <div className="sc-page" aria-busy="true" style={{ maxWidth: narrow ? 880 : "var(--layout-content-max)", margin: "0 auto", display: "flex", flexDirection: "column", gap: 24 }}>
      <span className="sc-sr-only" role="status">กำลังโหลด</span>
      <header style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="sc-pagehead-row">
          <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0, maxWidth: 760 }}>
            {eyebrow && <SkelText cls="sc-overline" width={96} />}
            {typeof title === "string" ? <h1 className="sc-h1" style={{ textWrap: "pretty" }}>{title}</h1> : <SkelText cls="sc-h1" width={title ?? 280} />}
            {typeof description === "string" ? <p className="sc-body" style={{ margin: 0, color: "var(--color-text-secondary)" }}>{description}</p>
              : description ? <SkelText cls="sc-body" lines={description} width="100%" last="55%" /> : null}
            {meta}
          </div>
          {actions != null && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {typeof actions === "number" ? Array.from({ length: actions }, (_, i) => <SkelButton key={i} width={i ? 150 : 130} />) : actions}
            </div>
          )}
        </div>
      </header>
      {children}
    </div>
  );
}

/** Same structure as <Card>. `title`/`subtitle`: real text, or true for a placeholder line. */
export function CardSkeleton({ title, subtitle, action, compact, children, style }: {
  title?: string | boolean; subtitle?: string | boolean; action?: "badge" | "button"; compact?: boolean; children?: ReactNode; style?: React.CSSProperties;
}) {
  return (
    <section className={"sc-card" + (compact ? " sc-card--compact" : "")} style={style} aria-hidden="true">
      {(title || action) && (
        <div className="sc-card__head">
          <div style={{ minWidth: 0, flex: 1 }}>
            {typeof title === "string" ? <h3 className="sc-card__title">{title}</h3> : title ? <SkelText cls="sc-card__title" width="45%" /> : null}
            {typeof subtitle === "string" ? <p className="sc-card__sub">{subtitle}</p> : subtitle ? <SkelText cls="sc-card__sub" width="70%" style={{ marginTop: 2 }} /> : null}
          </div>
          {action === "badge" ? <SkelBadge /> : action === "button" ? <SkelButton size="sm" width={96} /> : null}
        </div>
      )}
      {children}
    </section>
  );
}

/** Same box as <StatCard>; the label is static so it is real text. */
export function StatCardSkeleton({ label, caption }: { label: string; caption?: boolean }) {
  return (
    <section className="sc-card" style={{ gap: 12 }} aria-hidden="true">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <span className="sc-stat__label">{label}</span>
        <Skeleton width={36} height={36} radius={8} />
      </div>
      <SkelText cls="sc-stat__value" width={48} />
      {caption && <SkelText cls="sc-body-sm" width="60%" style={{ marginTop: -4 }} />}
    </section>
  );
}

/** Same box as <CompetitionCard>. */
export function CompetitionCardSkeleton({ metaLines = 2, actions = false, reason = false }: { metaLines?: number; actions?: boolean; reason?: boolean }) {
  return (
    <article className="sc-comp" aria-hidden="true">
      <div className="sc-comp__poster"><span className="sc-skel" style={{ position: "absolute", inset: 0, borderRadius: 0 }} /></div>
      <div className="sc-comp__body">
        <div style={{ display: "flex", gap: 6 }}><SkelBadge width={64} /><SkelBadge width={88} /></div>
        <div>
          <SkelText cls="sc-comp__title" lines={2} width="95%" last="55%" />
          <SkelText cls="sc-comp__org" width="50%" style={{ marginTop: 2 }} />
        </div>
        <div className="sc-meta" style={{ flexDirection: "column", gap: 4 }}>
          {Array.from({ length: metaLines }, (_, i) => <SkelText key={i} cls="" width={i % 2 ? "55%" : "70%"} style={{ lineHeight: "20px", fontSize: 13 }} />)}
        </div>
        {reason && <div className="sc-comp__why"><SkelText cls="" lines={2} last="70%" style={{ lineHeight: "20px" }} /></div>}
        {actions && <div style={{ display: "flex", gap: 8, marginTop: "auto" }}><SkelButton size="sm" width={92} /></div>}
      </div>
    </article>
  );
}

/** Rows of a list inside a card: a primary line, an optional secondary line, an optional trailing badge/button. */
export function ListRowsSkeleton({ rows = 4, secondary = true, trailing, padding = "12px 0", divided = true }: {
  rows?: number; secondary?: boolean; trailing?: "badge" | "button"; padding?: string; divided?: boolean;
}) {
  return (
    <div className={divided ? "divided" : "stack-sm"} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <SkelText cls="sc-body" width={["70%", "55%", "62%", "48%"][i % 4]} />
            {secondary && <SkelText cls="sc-body-sm" width={["45%", "38%", "50%", "30%"][i % 4]} />}
          </div>
          {trailing === "badge" ? <SkelBadge /> : trailing === "button" ? <SkelButton size="sm" width={88} /> : null}
        </div>
      ))}
    </div>
  );
}

/** A search box (+ button) row like the filter forms on list pages. */
export function SearchBarSkeleton({ button = true }: { button?: boolean }) {
  return (
    <div className="row" style={{ gap: 8 }} aria-hidden="true">
      <span className="sc-skel" style={{ display: "block", flex: "1 1 280px", height: 40, borderRadius: "var(--radius-control)" }} />
      {button && <SkelButton width={72} />}
    </div>
  );
}

/** Filter chips row(s). */
export function ChipsSkeleton({ rows = [7, 4] }: { rows?: number[] }) {
  return (
    <div className="stack-sm" aria-hidden="true">
      {rows.map((n, r) => (
        <div key={r} className="row">{Array.from({ length: n }, (_, i) => <span key={i} className="sc-skel" style={{ display: "inline-block", width: [72, 96, 64, 110, 84][i % 5], height: 36, borderRadius: 999 }} />)}</div>
      ))}
    </div>
  );
}

/** Competition detail: header with status badges, detail cards on the left, poster on the right. */
export function CompetitionDetailSkeleton({ actions, cards }: { actions: ReactNode; cards: { title: string | boolean; lines: number }[] }) {
  return (
    <PageSkeleton eyebrow title={360} description={1} actions={actions}
      meta={<div className="row" style={{ marginTop: 4 }}><SkelBadge width={88} /><SkelBadge width={110} /></div>}>
      <div className="sc-twocol" style={{ ["--side" as string]: "320px" }}>
        <div className="stack" style={{ gap: 24, minWidth: 0 }}>
          {cards.map((c, i) => (
            <CardSkeleton key={i} title={c.title}>
              <SkelText cls="sc-body" lines={c.lines} last="65%" />
            </CardSkeleton>
          ))}
        </div>
        <div className="stack">
          <div style={{ position: "relative", aspectRatio: "3/4", borderRadius: 8, overflow: "hidden", border: "1px solid var(--color-border)" }}>
            <span className="sc-skel" style={{ position: "absolute", inset: 0, borderRadius: 0 }} />
          </div>
        </div>
      </div>
    </PageSkeleton>
  );
}
