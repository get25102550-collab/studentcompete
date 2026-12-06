import { CalendarClock } from "lucide-react";
import { thDate } from "@/lib/format";
import type { ScheduleItem } from "@/lib/competitions/schedule";

const range = (s: ScheduleItem) => `${thDate(s.date)}${s.end_date && s.end_date !== s.date ? ` – ${thDate(s.end_date)}` : ""}`;

/** Dated items with the organizer's own headings, one per line. */
export function ScheduleList({ items, inline }: { items: ScheduleItem[]; inline?: boolean }) {
  if (!items.length) return null;
  if (inline) {
    return (
      <span className="sc-body-sm stack-sm" style={{ gap: 2 }}>
        {items.map((s, i) => <span key={i}><span lang="th" data-no-translate>{s.label}</span> {range(s)}</span>)}
      </span>
    );
  }
  return (
    <div className="stack-sm">
      <span className="sc-overline row" style={{ gap: 6 }}><CalendarClock size={14} aria-hidden />กำหนดการ</span>
      <ul className="list-reset" style={{ border: "1px solid var(--color-border)", borderRadius: 8 }}>
        {items.map((s, i) => (
          <li key={i} className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "8px 12px", borderTop: i ? "1px solid var(--color-border)" : undefined }}>
            <strong lang="th" data-no-translate style={{ overflowWrap: "anywhere" }}>{s.label}</strong>
            <span className="sc-body-sm" style={{ whiteSpace: "nowrap" }}>{range(s)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
