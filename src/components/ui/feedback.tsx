import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CircleAlert, CircleCheck, Info, Inbox, TriangleAlert, CloudOff } from "lucide-react";
import { Ico, cx } from "./core";

const AL: Record<string, LucideIcon> = { info: Info, success: CircleCheck, warning: TriangleAlert, error: CircleAlert };
export function Alert({ tone = "info", title, children, action }: { tone?: "info" | "success" | "warning" | "error"; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={`sc-alert sc-alert--${tone}`} role={tone === "error" || tone === "warning" ? "alert" : "status"}>
      <Ico icon={AL[tone]} size={18} />
      <div style={{ flex: 1, minWidth: 0 }}>
        {title && <p className="sc-alert__title">{title}</p>}
        {children && <div className="sc-alert__body">{children}</div>}
        {action && <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>{action}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon = Inbox, title, description, primary, secondary }: { icon?: LucideIcon; title: string; description?: ReactNode; primary?: ReactNode; secondary?: ReactNode }) {
  return (
    <div className="sc-state">
      <span className="sc-state__icon"><Ico icon={icon} size={24} /></span>
      <h3 className="sc-state__title">{title}</h3>
      {description && <p className="sc-state__desc">{description}</p>}
      {(primary || secondary) && <div className="sc-state__actions">{primary}{secondary}</div>}
    </div>
  );
}

export function ErrorState({ title = "เกิดข้อผิดพลาด", description = "เราโหลดเนื้อหานี้ไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง", action }: { title?: string; description?: string; action?: ReactNode }) {
  return (
    <div className="sc-state sc-state--error" role="alert">
      <span className="sc-state__icon"><Ico icon={CloudOff} size={24} /></span>
      <h3 className="sc-state__title">{title}</h3>
      <p className="sc-state__desc">{description}</p>
      {action && <div className="sc-state__actions">{action}</div>}
    </div>
  );
}

export function ProgressBar({ value = 0, max = 100, label, valueText, size = "md", tone = "green" }: { value?: number; max?: number; label?: string; valueText?: string; size?: "sm" | "md"; tone?: "green" | "navy" | "warning" }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={cx("sc-progress", size === "sm" && "sc-progress--sm")}>
      {(label || valueText) && (
        <div className="sc-progress__head">
          <span className="sc-progress__label">{label}</span>
          <span className="sc-progress__value">{valueText ?? Math.round(pct) + "%"}</span>
        </div>
      )}
      <div className="sc-progress__track" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-valuetext={valueText}>
        <div className={cx("sc-progress__fill", tone !== "green" && `sc-progress__fill--${tone}`)} style={{ width: pct + "%" }} data-grow />
      </div>
    </div>
  );
}

export function ProgressCircle({ value = 0, max = 100, size = 88, stroke = 8, label, caption }: { value?: number; max?: number; size?: number; stroke?: number; label?: string; caption?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className="sc-ring" style={{ width: size, height: size }} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={caption}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-muted)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-primary-brand)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset 260ms", transform: "rotate(-90deg)", transformOrigin: "50% 50%" }} />
      </svg>
      <div className="sc-ring__label">
        <span className="sc-ring__value" style={{ fontSize: size * 0.22 }}>{label ?? Math.round(pct * 100) + "%"}</span>
        {caption && size >= 80 && <span className="sc-ring__cap">{caption}</span>}
      </div>
    </div>
  );
}

export function Skeleton({ width = "100%", height = 16, radius, circle, style }: { width?: number | string; height?: number; radius?: number; circle?: boolean; style?: React.CSSProperties }) {
  return <span className="sc-skel" aria-hidden="true" style={{ display: "block", width: circle ? height : width, height, borderRadius: circle ? "50%" : radius, ...style }} />;
}

export function SkeletonCard() {
  return (
    <div className="sc-card sc-card--compact" aria-busy="true" aria-label="กำลังโหลด">
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <Skeleton circle height={36} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <Skeleton width="60%" height={14} />
          <Skeleton width="40%" height={12} />
        </div>
      </div>
      <Skeleton height={12} />
      <Skeleton width="80%" height={12} />
    </div>
  );
}
