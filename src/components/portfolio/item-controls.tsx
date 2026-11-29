import { Eye, EyeOff, Trash2 } from "@/components/ui/icons";
import { Badge } from "@/components/ui/core";
import { ConfirmSubmit } from "@/components/ui/forms";
import { deleteItem, setItemVisibility } from "@/app/(app)/portfolio/actions";

type Table = "projects" | "competition_entries" | "achievements" | "certificates" | "skill_evidence";

export function ItemControls({ table, id, isPublic, label }: { table: Table; id: string; isPublic: boolean; label: string }) {
  return (
    <div className="inline-form">
      <Badge size="sm" tone={isPublic ? "success" : "neutral"} icon={isPublic ? Eye : EyeOff}>{isPublic ? "แสดงต่อสาธารณะ" : "ส่วนตัว"}</Badge>
      <form action={setItemVisibility}>
        <input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} /><input type="hidden" name="public" value={isPublic ? "0" : "1"} />
        <button type="submit" className="sc-btn sc-btn--ghost sc-btn--sm">{isPublic ? "ซ่อน" : "แสดง"}</button>
      </form>
      <form action={deleteItem}>
        <input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} />
        <ConfirmSubmit variant="ghost" icon={Trash2} title={`ลบ “${label}”?`} description="ลบแล้วกู้คืนไม่ได้ ไฟล์แนบจะถูกลบด้วย" confirmLabel="ลบ">ลบ</ConfirmSubmit>
      </form>
    </div>
  );
}
