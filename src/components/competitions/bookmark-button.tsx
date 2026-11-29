import { Bookmark, BookmarkCheck } from "@/components/ui/icons";
import { Ico } from "@/components/ui/core";
import { toggleBookmark } from "@/app/(app)/competitions/actions";

export function BookmarkButton({ competitionId, saved, size = "sm" }: { competitionId: string; saved: boolean; size?: "sm" | "md" }) {
  return (
    <form action={toggleBookmark}>
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="saved" value={saved ? "1" : "0"} />
      <button type="submit" className={`sc-btn ${saved ? "sc-btn--secondary" : "sc-btn--outline"} ${size === "sm" ? "sc-btn--sm" : ""}`} aria-pressed={saved}>
        <Ico icon={saved ? BookmarkCheck : Bookmark} size={16} />{saved ? "บันทึกแล้ว" : "บันทึก"}
      </button>
    </form>
  );
}
