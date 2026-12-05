import { Award } from "@/components/ui/icons";
import { Ico } from "@/components/ui/core";

/** The one referral achievement: shown in the Referral Center, on /profile and on public portfolios. */
export function ReferralBadge({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className={`ref-badge${size === "sm" ? " ref-badge--sm" : ""}`} title="ชวนเพื่อนมาใช้ StudentCompete สำเร็จครบ 3 คน">
      <Ico icon={Award} size={size === "sm" ? 13 : 15} />
      Referral Badge
    </span>
  );
}
