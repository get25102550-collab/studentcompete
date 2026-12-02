import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ScMark } from "./sc-mark";
import {
  Calendar, Check, CircleDot, Clock, Hourglass, Loader, Lock, Minus, Pencil, X, ArrowDownRight, ArrowUpRight,
} from "lucide-react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Ico({ icon: I, size = 16, className, label }: { icon: LucideIcon; size?: number; className?: string; label?: string }) {
  return <I size={size} className={cx("sc-icon", className)} aria-hidden={label ? undefined : true} aria-label={label} strokeWidth={2} />;
}

type Variant = "primary" | "secondary" | "outline" | "ghost" | "destructive";
type Size = "sm" | "md" | "lg";
const btnClass = (variant: Variant, size: Size, block?: boolean, loading?: boolean, className?: string) =>
  cx("sc-btn", `sc-btn--${variant}`, size !== "md" && `sc-btn--${size}`, block && "sc-btn--block", loading && "sc-btn--loading", className);

export function Button({
  variant = "primary", size = "md", icon, iconRight, loading, block, className, children, type = "button", ...rest
}: ComponentProps<"button"> & { variant?: Variant; size?: Size; icon?: LucideIcon; iconRight?: LucideIcon; loading?: boolean; block?: boolean }) {
  const is = size === "lg" ? 18 : 16;
  return (
    <button type={type} className={btnClass(variant, size, block, loading, className)} aria-busy={loading || undefined} {...rest}>
      {icon && <Ico icon={icon} size={is} />}
      {children}
      {iconRight && <Ico icon={iconRight} size={is} />}
      {loading && <span className="sc-spinner" aria-hidden="true" />}
      {loading && <span className="sc-sr-only">กำลังดำเนินการ</span>}
    </button>
  );
}

export function LinkButton({
  href, variant = "primary", size = "md", icon, iconRight, block, className, children, external, download, ...rest
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string; variant?: Variant; size?: Size; icon?: LucideIcon; iconRight?: LucideIcon; block?: boolean; external?: boolean; download?: boolean }) {
  const is = size === "lg" ? 18 : 16;
  const inner = (
    <>
      {icon && <Ico icon={icon} size={is} />}
      {children}
      {iconRight && <Ico icon={iconRight} size={is} />}
    </>
  );
  // A plain link for file downloads: next/link would prefetch the file.
  if (download)
    return (
      <a href={href} download className={btnClass(variant, size, block, false, className)} style={{ textDecoration: "none" }}>
        {inner}
      </a>
    );
  if (external)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={btnClass(variant, size, block, false, className)} style={{ textDecoration: "none" }}>
        {inner}
      </a>
    );
  return (
    <Link href={href} className={btnClass(variant, size, block, false, className)} style={{ textDecoration: "none" }} {...rest}>
      {inner}
    </Link>
  );
}

export function IconButton({ icon, label, variant = "ghost", size = "md", dot, className, ...rest }:
  ComponentProps<"button"> & { icon: LucideIcon; label: string; variant?: Variant; size?: Size; dot?: boolean }) {
  return (
    <button type="button" className={cx("sc-btn", "sc-iconbtn", `sc-btn--${variant}`, size !== "md" && `sc-btn--${size}`, className)} aria-label={label} title={label} {...rest}>
      <Ico icon={icon} size={size === "sm" ? 16 : 20} />
      {dot && <span className="sc-dot" aria-hidden="true" />}
    </button>
  );
}

export type Tone = "neutral" | "success" | "warning" | "error" | "info" | "outline" | "navy";
export function Badge({ tone = "neutral", size = "md", icon, children, className }: { tone?: Tone; size?: "sm" | "md"; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cx("sc-badge", `sc-badge--${tone}`, size === "sm" && "sc-badge--sm", className)}>
      {icon && <Ico icon={icon} size={12} />}
      {children}
    </span>
  );
}

const STATUS: Record<string, [Tone, LucideIcon, string]> = {
  open: ["success", CircleDot, "เปิดรับสมัคร"],
  "closing-soon": ["warning", Clock, "ใกล้ปิดรับ"],
  upcoming: ["info", Calendar, "เร็ว ๆ นี้"],
  closed: ["neutral", Lock, "ปิดรับแล้ว"],
  "in-progress": ["info", Loader, "กำลังดำเนินการ"],
  completed: ["success", Check, "เสร็จแล้ว"],
  pending: ["warning", Hourglass, "รอดำเนินการ"],
  accepted: ["success", Check, "ตอบรับแล้ว"],
  declined: ["error", X, "ไม่ได้รับการตอบรับ"],
  withdrawn: ["neutral", X, "ยกเลิกแล้ว"],
  draft: ["neutral", Pencil, "ฉบับร่าง"],
};
export function StatusBadge({ status, label, size = "md" }: { status: string; label?: string; size?: "sm" | "md" }) {
  const s = STATUS[status] ?? STATUS.open;
  return <Badge tone={s[0]} icon={s[1]} size={size}>{label ?? s[2]}</Badge>;
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}
export function Avatar({ name = "", src, size = 32 }: { name?: string | null; src?: string | null; size?: number }) {
  return (
    <span className="sc-avatar" style={{ ["--s" as string]: size + "px", fontSize: Math.max(10, size * 0.38) }} role="img" aria-label={name ?? ""}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" /> : initials(name ?? "")}
    </span>
  );
}
export function AvatarStack({ names, max = 4, size = 28 }: { names: string[]; max?: number; size?: number }) {
  const shown = names.slice(0, max), extra = names.length - shown.length;
  return (
    <span className="sc-avatar-stack">
      {shown.map((n, i) => <Avatar key={i} name={n} size={size} />)}
      {extra > 0 && (
        <span className="sc-avatar" style={{ ["--s" as string]: size + "px", background: "var(--color-surface-muted)", color: "var(--color-text-secondary)" }}>+{extra}</span>
      )}
    </span>
  );
}

export function Tag({ children, icon }: { children: ReactNode; icon?: LucideIcon }) {
  return <span className="sc-tag">{icon && <Ico icon={icon} size={14} />}{children}</span>;
}

export function Wordmark({ tone = "light", size = 18, compact = false }: { tone?: "light" | "dark"; size?: number; compact?: boolean }) {
  return (
    <span className={cx("sc-wordmark", tone === "light" && "sc-wordmark--light", compact && "sc-wordmark--compact")} style={{ fontSize: size }}>
      <ScMark size={Math.round(size * 1.5)} className="sc-wordmark__mark" />
      {!compact && <span className="sc-wordmark__text">Student<span className="sc-wordmark__accent">Compete</span></span>}
    </span>
  );
}

export function Card({
  title, subtitle, action, footer, children, variant, padding, interactive, selected, className, as: As = "section", style, id,
}: {
  title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; footer?: ReactNode; children?: ReactNode;
  variant?: "muted"; padding?: "compact" | "none"; interactive?: boolean; selected?: boolean; className?: string;
  as?: "section" | "div" | "article" | "li"; style?: React.CSSProperties; id?: string;
}) {
  return (
    <As id={id} style={style} className={cx("sc-card", padding === "compact" && "sc-card--compact", padding === "none" && "sc-card--flush",
      variant === "muted" && "sc-card--muted", interactive && "sc-card--interactive", selected && "sc-card--selected", className)}>
      {(title || action) && (
        <div className="sc-card__head">
          <div style={{ minWidth: 0 }}>
            {title && <h3 className="sc-card__title">{title}</h3>}
            {subtitle && <p className="sc-card__sub">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
      {footer && <div className="sc-card__foot">{footer}</div>}
    </As>
  );
}

export function StatCard({ label, value, icon, delta, deltaTone = "neutral", caption }: {
  label: string; value: ReactNode; icon?: LucideIcon; delta?: string; deltaTone?: "positive" | "negative" | "neutral"; caption?: string;
}) {
  const color = deltaTone === "positive" ? "var(--color-success-text)" : deltaTone === "negative" ? "var(--color-error-text)" : "var(--color-text-secondary)";
  const D = deltaTone === "negative" ? ArrowDownRight : deltaTone === "positive" ? ArrowUpRight : Minus;
  return (
    <section className="sc-card" style={{ gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <span className="sc-stat__label">{label}</span>
        {icon && <span className="sc-stat__icon"><Ico icon={icon} size={18} /></span>}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <span className="sc-stat__value" data-countup>{value}</span>
        {delta && <span className="sc-stat__delta" style={{ color }}><Ico icon={D} size={14} />{delta}</span>}
      </div>
      {caption && <span style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: -4 }}>{caption}</span>}
    </section>
  );
}

/** Tabs rendered as links (URL-driven so state survives refresh). */
export function LinkTabs({ tabs, active }: { tabs: { href: string; id: string; label: string; count?: number }[]; active: string }) {
  return (
    <div className="sc-tabs" role="tablist">
      {tabs.map((t) => (
        <Link key={t.id} href={t.href} role="tab" className="sc-tab" aria-selected={active === t.id} style={{ textDecoration: "none" }}>
          {t.label}
          {t.count != null && <span className="sc-badge sc-badge--neutral sc-badge--sm">{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}
