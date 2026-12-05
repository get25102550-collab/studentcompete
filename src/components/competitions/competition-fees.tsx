import { Wallet } from "lucide-react";
import { getCompetitionFees } from "@/lib/data/competition-fees";
import { feeAmountText, type FeeItem } from "@/lib/competitions/fees";

/** Application fees from the organizer, one line per item: heading, note, and amount on the right. */
export function CompetitionFees({ items }: { items: FeeItem[] }) {
  if (!items.length) return null;
  return (
    <div className="stack-sm">
      <span className="sc-overline row" style={{ gap: 6 }}><Wallet size={14} aria-hidden />ค่าใช้จ่ายในการสมัคร</span>
      <ul className="list-reset" style={{ border: "1px solid var(--color-border)", borderRadius: 8 }}>
        {items.map((f, i) => {
          const amount = feeAmountText(f.amount);
          return (
            <li key={i} className="row"
              style={{ alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "nowrap", padding: "10px 12px", borderTop: i ? "1px solid var(--color-border)" : undefined }}>
              <span className="stack-sm" style={{ gap: 2, minWidth: 0, flex: 1 }}>
                <strong style={{ overflowWrap: "anywhere" }}>{f.label}</strong>
                {f.note && <span className="sc-body-sm sc-secondary" style={{ overflowWrap: "anywhere" }}>{f.note}</span>}
              </span>
              {amount && (
                <strong style={{ flex: "none", whiteSpace: "nowrap", color: f.amount === 0 ? "var(--color-success-text)" : "var(--color-primary-text)" }}>
                  {amount}
                </strong>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Fetches and shows a competition's fees; renders nothing when there are none (or before the migration). */
export async function CompetitionFeesFor({ competitionId }: { competitionId: string }) {
  return <CompetitionFees items={await getCompetitionFees(competitionId)} />;
}
