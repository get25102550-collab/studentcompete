import { ClipboardList, ExternalLink, FileText, Globe, Link2, MessageCircle, MessagesSquare, CirclePlay, type LucideIcon } from "lucide-react";
import { getCompetitionLinks } from "@/lib/data/competition-links";
import { linkKind, linkLabel, type ExtraLink, type LinkKind } from "@/lib/competitions/extra-links";

const ICON: Record<LinkKind, LucideIcon> = {
  form: ClipboardList, facebook: Globe, line: MessageCircle, youtube: CirclePlay, drive: FileText,
  discord: MessagesSquare, instagram: Link2, tiktok: Link2, link: Link2,
};

const SOURCE: Record<LinkKind, string | null> = {
  form: "Google Form", facebook: "Facebook", line: "LINE", youtube: "YouTube", drive: "Google Drive",
  discord: "Discord", instagram: "Instagram", tiktok: "TikTok", link: null,
};

function host(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

/** Extra links from the organizer (registration form, Facebook page, LINE group…), each opening in a new tab. */
export function CompetitionLinks({ links }: { links: ExtraLink[] }) {
  if (!links.length) return null;
  return (
    <div className="stack-sm">
      <span className="sc-overline">ลิงก์ที่เกี่ยวข้อง</span>
      <ul className="list-reset stack-sm">
        {links.map((l) => {
          const kind = linkKind(l.url);
          const Icon = ICON[kind];
          const source = kind === "form" && /forms\.(office|microsoft)\.com/i.test(l.url) ? "Microsoft Forms" : SOURCE[kind];
          return (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="row"
                style={{ alignItems: "flex-start", gap: 12, flexWrap: "nowrap", padding: "10px 12px", border: "1px solid var(--color-border)", borderRadius: 8, textDecoration: "none", color: "inherit" }}>
                <span aria-hidden style={{ display: "grid", placeItems: "center", flex: "none", width: 32, height: 32, borderRadius: 8, background: "var(--color-primary-subtle)", color: "var(--color-primary-text)" }}>
                  <Icon size={16} />
                </span>
                <span className="stack-sm" style={{ gap: 2, minWidth: 0, flex: 1 }}>
                  <strong style={{ overflowWrap: "anywhere" }}>{linkLabel(l)}</strong>
                  {l.note && <span className="sc-body-sm sc-secondary" style={{ overflowWrap: "anywhere" }}>{l.note}</span>}
                  <span className="sc-body-sm sc-muted" style={{ overflowWrap: "anywhere" }}>{source ?? host(l.url)}</span>
                </span>
                <ExternalLink size={14} aria-hidden style={{ flex: "none", marginTop: 4, opacity: 0.7 }} />
                <span className="sc-sr-only">(เปิดในแท็บใหม่)</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Fetches and shows a competition's extra links; renders nothing when there are none (or before the migration). */
export async function CompetitionLinksFor({ competitionId }: { competitionId: string }) {
  return <CompetitionLinks links={await getCompetitionLinks(competitionId)} />;
}
