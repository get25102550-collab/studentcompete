import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUp, BadgeCheck, CalendarClock, CalendarDays, Check, CircleCheckBig, CircleHelp, ClipboardCheck, Download, FileCheck, Flag, GraduationCap, ImageOff, MapPin, Wallet, TrendingUp, UserRound, Users } from "lucide-react";
import { LEVELS, levelName, EVIDENCE_TYPES, type EvidenceType, type LevelState } from "@/lib/domain/levels";
import type { RecommendationType } from "@/lib/domain/matching";
import { Ico, LinkButton, StatusBadge, cx } from "./core";
import { categoryLabel } from "@/lib/options";

export function Bars({ level }: { level: LevelState }) {
  const n = typeof level === "number" ? level : 0;
  return <span className="sc-bars" aria-hidden="true">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}</span>;
}

export function SkillLevelBadge({ level, size = "md", showNumber = true }: { level: LevelState; size?: "sm" | "md"; showNumber?: boolean }) {
  const num = typeof level === "number";
  return (
    <span className={cx("sc-lvl", size === "sm" && "sc-lvl--sm", level === "insufficient" && "sc-lvl--insufficient", !num && level !== "insufficient" && "sc-lvl--none")}
      aria-label={num ? `ระดับ ${level} จาก 4, ${levelName(level)}` : levelName(level)}>
      <Bars level={level} />
      {num && showNumber && <span className="sc-lvl__num">L{level}</span>}
      <span>{levelName(level)}</span>
    </span>
  );
}

/** A level estimated from evidence (not assessed). Distinct colour and an explicit "คาดการณ์" label. */
export function EstimatedLevelBadge({ level, size = "md" }: { level: 1 | 2 | 3 | 4; size?: "sm" | "md" }) {
  return (
    <span className={cx("sc-lvl sc-lvl--estimate", size === "sm" && "sc-lvl--sm")} aria-label={`ระดับคาดการณ์ ${level} จาก 4, ${levelName(level)} ยังไม่ได้ยืนยันด้วยการประเมิน`}>
      <Bars level={level} />
      <span>คาดการณ์</span>
      <span className="sc-lvl__num">L{level}</span>
      <span>{levelName(level)}</span>
    </span>
  );
}

export function SkillLevelIndicator({ level, target, showLabels = false, label, estimated = false }: { level: LevelState; target?: number | null; showLabels?: boolean; label?: string; estimated?: boolean }) {
  const n = typeof level === "number" ? level : 0;
  const mod = estimated ? " sc-lvlind--estimate" : level === "insufficient" ? " sc-lvlind--insufficient" : level === "none" ? " sc-lvlind--none" : "";
  const text = (label ? label + ": " : "") + (estimated ? "ระดับคาดการณ์ " : "") + levelName(level) + (target ? `, เป้าหมาย ${levelName(target as LevelState)}` : "");
  return (
    <div className={"sc-lvlind" + mod} role="img" aria-label={text}>
      <div className="sc-lvlind__track">
        {[1, 2, 3, 4].map((i) => <span key={i} data-seg={i} className={"sc-lvlind__seg" + (i <= n ? " on" : target && i <= target ? " target" : "")} />)}
      </div>
      {showLabels && <div className="sc-lvlind__labels">{LEVELS.map((l) => <span key={l.level} className={l.level === n ? "cur" : ""}>{l.th}</span>)}</div>}
    </div>
  );
}

export function SkillComparison({ rows, currentLabel = "ระดับของคุณ", targetLabel = "ที่ต้องการ" }: { rows: { name: string; current: LevelState; required: number }[]; currentLabel?: string; targetLabel?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {rows.map((r, i) => {
        const known = typeof r.current === "number";
        const gap = known ? r.required - (r.current as number) : 0;
        return (
          <div key={i} className="sc-cmp-row" style={{ display: "grid", gridTemplateColumns: "minmax(140px,1.4fr) minmax(120px,2fr) auto", gap: 16, alignItems: "center", padding: "12px 0", borderBottom: i < rows.length - 1 ? "1px solid var(--color-border)" : 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{r.name}</div>
              <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>{currentLabel}: {levelName(r.current)} · {targetLabel}: {levelName(r.required as LevelState)}</div>
            </div>
            <SkillLevelIndicator level={r.current} target={r.required} label={r.name} />
            <span style={{ fontSize: 12, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap",
              color: !known ? "var(--color-warning-text)" : gap > 0 ? "var(--color-text-heading)" : "var(--color-success-text)" }}>
              <Ico icon={!known ? CircleHelp : gap > 0 ? ArrowUp : Check} size={14} />
              {!known ? "ต้องมีหลักฐาน" : gap > 0 ? `อีก ${gap} ระดับ` : "ผ่านเกณฑ์"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const EV_ICON = { self: UserRound, assessed: ClipboardCheck, evidence: FileCheck, verified: BadgeCheck };
export function EvidenceTypeTag({ type }: { type: EvidenceType }) {
  const t = EVIDENCE_TYPES[type];
  return <span className={`sc-evtype sc-evtype--${type}`} title={t.desc}><Ico icon={EV_ICON[type]} size={12} />{t.label}</span>;
}

const REC = { ready: [CircleCheckBig, "พร้อมท้าทาย"], growth: [TrendingUp, "ควรเตรียมตัวเพิ่มเติม"], future: [Flag, "เป้าหมายในอนาคต"] } as const;
export function RecommendationLabel({ type }: { type: RecommendationType }) {
  const [I, label] = REC[type];
  return <span className={`sc-rec sc-rec--${type}`}><Ico icon={I} size={14} />{label}</span>;
}

/** The 3:4 poster on a detail page, with a button that saves it as a file. */
export function PosterFrame({ url, title, category, downloadHref }: { url?: string | null; title: string; category?: string | null; downloadHref: string }) {
  return (
    <div className="stack-sm">
      <div style={{ position: "relative", aspectRatio: "3/4", borderRadius: 8, overflow: "hidden", border: "1px solid var(--color-border)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt={`โปสเตอร์ทางการ: ${title}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <PosterPlaceholder category={category} />}
      </div>
      {url && <LinkButton href={downloadHref} download variant="outline" size="sm" icon={Download} block>ดาวน์โหลดโปสเตอร์</LinkButton>}
    </div>
  );
}

export function PosterPlaceholder({ category }: { category?: string | null }) {
  return (
    <div className="sc-poster-ph" role="img" aria-label="ไม่มีโปสเตอร์ทางการ" style={{ justifyContent: "flex-end" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <Ico icon={ImageOff} size={20} className="ph-icon" />
        {category && <span className="sc-poster-ph__cat">{categoryLabel(category)}</span>}
        <span className="sc-poster-ph__note">ไม่มีโปสเตอร์ทางการ</span>
        <span className="sc-poster-ph__mark" style={{ marginTop: 8, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,.12)" }}>Student<span className="sc-wordmark__accent">Compete</span></span>
      </div>
    </div>
  );
}

export function CompetitionCard({ href, title, organizer, category, deadline, format, eligibility, status, poster, recommendation, reason, actions, sample, location, dates, fee }: {
  href: string; title: string; organizer: string; category?: string | null; deadline?: string | null; format?: string; eligibility?: string;
  status: string; poster?: string | null; recommendation?: RecommendationType | null; reason?: string; actions?: ReactNode; sample?: boolean; location?: string;
  /** Camps: when the camp runs, and what it costs. */
  dates?: string; fee?: string;
}) {
  return (
    <article className="sc-comp" data-tilt>
      <div className="sc-comp__poster">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {poster ? <img src={poster} alt={`โปสเตอร์ทางการ: ${title}`} loading="lazy" /> : <PosterPlaceholder category={category} />}
        <span className="sc-comp__status"><StatusBadge status={status} /></span>
      </div>
      <div className="sc-comp__body">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {recommendation && <RecommendationLabel type={recommendation} />}
          {category && <span className="sc-badge sc-badge--outline">{categoryLabel(category)}</span>}
          {sample && <span className="sc-badge sc-badge--warning sc-badge--sm">ตัวอย่างสมมติ</span>}
        </div>
        <div>
          <h3 className="sc-comp__title"><Link href={href}>{title}</Link></h3>
          <p className="sc-comp__org">{organizer}</p>
        </div>
        <div className="sc-meta" style={{ flexDirection: "column", gap: 4 }}>
          {deadline && <span><Ico icon={CalendarClock} size={14} />สมัครภายใน {deadline}</span>}
          {dates && <span><Ico icon={CalendarDays} size={14} />{dates}</span>}
          {format && <span><Ico icon={Users} size={14} />{format}</span>}
          {fee && <span><Ico icon={Wallet} size={14} />{fee}</span>}
          {location && <span><Ico icon={MapPin} size={14} />{location}</span>}
          {eligibility && <span><Ico icon={GraduationCap} size={14} />{eligibility}</span>}
        </div>
        {reason && <p className="sc-comp__why"><strong>เหตุผลที่แนะนำ: </strong>{reason}</p>}
        {actions && <div style={{ display: "flex", gap: 8, marginTop: "auto", flexWrap: "wrap" }}>{actions}</div>}
      </div>
    </article>
  );
}
