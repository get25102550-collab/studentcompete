import { Layers } from "lucide-react";
import { getCompetitionTracks } from "@/lib/data/competition-tracks";
import { thDate } from "@/lib/format";
import type { TrackItem } from "@/lib/competitions/tracks";

/** Categories/tracks of a competition, each with its own closing date and event dates. */
export function CompetitionTracks({ items }: { items: TrackItem[] }) {
  if (!items.length) return null;
  return (
    <div className="stack-sm">
      <span className="sc-overline row" style={{ gap: 6 }}><Layers size={14} aria-hidden />ประเภทหรือหัวข้อการแข่งขันและกำหนดการ</span>
      <ul className="list-reset" style={{ border: "1px solid var(--color-border)", borderRadius: 8 }}>
        {items.map((t, i) => (
          <li key={i} className="stack-sm" style={{ gap: 2, padding: "10px 12px", borderTop: i ? "1px solid var(--color-border)" : undefined }}>
            <strong lang="th" data-no-translate style={{ overflowWrap: "anywhere" }}>{t.name}</strong>
            {(t.deadline || t.starts_on) && (
              <span className="sc-body-sm">
                {t.deadline && <>ปิดรับสมัคร {thDate(t.deadline)}</>}
                {t.deadline && t.starts_on && " · "}
                {t.starts_on && <>วันแข่ง {thDate(t.starts_on)}{t.ends_on && t.ends_on !== t.starts_on ? ` – ${thDate(t.ends_on)}` : ""}</>}
              </span>
            )}
            {t.note && <span className="sc-body-sm sc-secondary" lang="th" data-no-translate style={{ overflowWrap: "anywhere" }}>{t.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Fetches and shows a competition's tracks; renders nothing when there are none (or before the migration). */
export async function CompetitionTracksFor({ competitionId }: { competitionId: string }) {
  return <CompetitionTracks items={await getCompetitionTracks(competitionId)} />;
}
