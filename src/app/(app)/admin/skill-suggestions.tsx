import { Check, RefreshCw, Sparkles, X } from "@/components/ui/icons";
import { LEVELS } from "@/lib/domain/levels";
import type { Tables } from "@/lib/database.types";
import type { Domain } from "@/lib/data/skills";
import { Badge, Card } from "@/components/ui/core";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/forms";
import { approveAllSuggestions, decideSuggestion, reanalyzeCompetition } from "./ai-actions";

type Suggestion = Tables<"competition_skill_suggestions">;

/** Pending AI skill suggestions for one competition, each approved or rejected by an admin. */
export function SkillSuggestions({ competitionId, suggestions, current, catalog, aiReady }: {
  competitionId: string; suggestions: Suggestion[]; current: Map<number, number>; catalog: Domain[]; aiReady: boolean;
}) {
  const skills = new Map(catalog.flatMap((d) => d.skills).map((s) => [s.id, s]));
  const domains = new Map(catalog.map((d) => [d.id, d]));
  const pending = suggestions.filter((s) => s.status === "pending");
  return (
    <Card id="ai-skills" title={<span className="inline-form"><Sparkles size={18} aria-hidden /> ทักษะที่ AI แนะนำ</span>}
      subtitle="AI อ่านรายละเอียดการแข่งขันแล้วเสนอทักษะและระดับที่ควรมี ทักษะจะถูกใช้คำนวณความพร้อมของนักเรียนหลังจากคุณกดอนุมัติเท่านั้น">
      {!aiReady && <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ยังไม่ได้ตั้งค่า AI (GEMINI_API_KEY)</p>}
      {pending.length === 0 ? (
        <p className="sc-body-sm sc-secondary" style={{ margin: 0 }}>ไม่มีคำแนะนำที่รออนุมัติ</p>
      ) : (
        <div className="stack-sm">
          {pending.map((s) => {
            const sk = s.skill_id ? skills.get(s.skill_id) : null;
            const now = s.skill_id ? current.get(s.skill_id) : undefined;
            return (
              <ActionForm key={s.id} action={decideSuggestion} className="list-row" style={{ alignItems: "flex-start" }}>
                <input type="hidden" name="suggestion_id" value={s.id} />
                <div className="stack-sm" style={{ gap: 4, flex: "1 1 320px", minWidth: 0 }}>
                  <div className="inline-form">
                    <strong>{sk ? sk.name_th : s.new_name_th}</strong>
                    {!sk && <Badge tone="info" size="sm">ทักษะใหม่ · {domains.get(s.new_domain_id ?? 0)?.name_th}</Badge>}
                    {now !== undefined && <Badge tone="warning" size="sm">ตอนนี้กำหนดไว้ระดับ {now}</Badge>}
                    {!sk && s.similar_to && <Badge tone="warning" size="sm">{`คล้ายกับทักษะเดิม “${s.similar_to}” (${Math.round((s.similarity ?? 0) * 100)}%)`}</Badge>}
                  </div>
                  {!sk && <span className="sc-body-sm sc-muted">{s.new_name_en}{s.new_description_th ? ` · ${s.new_description_th}` : ""}</span>}
                  <span className="sc-body-sm sc-secondary">{s.reason}</span>
                  <FormMessage />
                </div>
                <div className="inline-form">
                  <label className="sc-body-sm inline-form">ระดับ
                    <select className="mini-select" name="required_level" defaultValue={String(s.required_level)} aria-label="ระดับที่ต้องการ">
                      {LEVELS.map((l) => <option key={l.level} value={l.level}>{l.level} · {l.th}</option>)}
                    </select>
                  </label>
                  <SubmitButton size="sm" name="decision" value="approve" icon={Check} pendingText="กำลังบันทึก">อนุมัติ</SubmitButton>
                  <SubmitButton size="sm" variant="ghost" name="decision" value="reject" icon={X}>ไม่ใช้</SubmitButton>
                </div>
              </ActionForm>
            );
          })}
          {!pending.some((s) => !s.skill_id) ? null : (
            <p className="sc-body-sm sc-muted" style={{ margin: 0 }}>ทักษะใหม่ที่อนุมัติจะถูกเพิ่มเข้าคลังทักษะ นักเรียนยืนยันได้ด้วยการแนบหลักฐาน (ยังไม่มีแบบทดสอบ)</p>
          )}
        </div>
      )}
      <div className="inline-form">
        {pending.length > 1 && (
          <ActionForm action={approveAllSuggestions}>
            <input type="hidden" name="competition_id" value={competitionId} />
            <SubmitButton size="sm" variant="outline" icon={Check} pendingText="กำลังอนุมัติ">อนุมัติทั้งหมด ({pending.length})</SubmitButton>
            <FormMessage />
          </ActionForm>
        )}
        {aiReady && (
          <ActionForm action={reanalyzeCompetition}>
            <input type="hidden" name="competition_id" value={competitionId} />
            <SubmitButton size="sm" variant="ghost" icon={RefreshCw} pendingText="AI กำลังวิเคราะห์">วิเคราะห์ใหม่ด้วย AI</SubmitButton>
            <FormMessage />
          </ActionForm>
        )}
      </div>
    </Card>
  );
}
