import { Bookmark, BookmarkCheck } from "@/components/ui/icons";
import { Ico } from "@/components/ui/core";
import { toggleCampBookmark } from "@/app/(app)/camps/actions";

export function CampBookmarkButton({ campId, saved, size = "sm" }: { campId: string; saved: boolean; size?: "sm" | "md" }) {
  return (
    <form action={toggleCampBookmark}>
      <input type="hidden" name="camp_id" value={campId} />
      <input type="hidden" name="saved" value={saved ? "1" : "0"} />
      <button type="submit" className={`sc-btn ${saved ? "sc-btn--secondary" : "sc-btn--outline"} ${size === "sm" ? "sc-btn--sm" : ""}`} aria-pressed={saved}>
        <Ico icon={saved ? BookmarkCheck : Bookmark} size={16} />{saved ? "บันทึกแล้ว" : "บันทึก"}
      </button>
    </form>
  );
}
