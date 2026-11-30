import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { bankReady } from "@/lib/question-bank/db";
import { availableBlueprints, blueprintReady } from "@/lib/question-bank/assessment-service";
import { thDate } from "@/lib/format";
import { Ico } from "@/components/ui/core";
import { ClipboardCheck, RefreshCw as Dumbbell } from "@/components/ui/icons";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/forms";
import { startBankAttemptAction } from "./bank-actions";

type Blueprint = Awaited<ReturnType<typeof availableBlueprints>>[number];
type Attempt = { id: string; blueprint_id: number; status: string; score_pct: number | null; passed: boolean | null; started_at: string };
export type BankRows = Map<number, { blueprint: Blueprint; open?: Attempt; last?: Attempt }[]>;

/** Bank-based assessments per skill (level check + practice). Empty until the feature is installed. */
export async function loadBankRows(userId: string): Promise<BankRows> {
  const out: BankRows = new Map();
  if (!(await bankReady())) return out;
  const admin = createAdminClient();
  const blueprints = await availableBlueprints(admin);
  if (!blueprints.length) return out;
  const { data: attempts } = await admin.from("bank_attempts").select("id,blueprint_id,status,score_pct,passed,started_at").eq("user_id", userId).order("started_at", { ascending: false }).limit(30);
  // Level checks first, then practice.
  for (const b of [...blueprints].sort((a, c) => a.proficiency_level - c.proficiency_level || (a.mode === "standardized" ? -1 : 1) - (c.mode === "standardized" ? -1 : 1))) {
    const mine = (attempts ?? []).filter((x) => x.blueprint_id === b.id);
    const open = mine.find((x) => x.status === "in_progress");
    // Students only see tests the bank can fill (an unfinished attempt stays reachable).
    if (!open && !(await blueprintReady(admin, b))) continue;
    out.set(b.skill_id, [...(out.get(b.skill_id) ?? []), { blueprint: b, open, last: mine.find((x) => x.status === "completed") }]);
  }
  return out;
}

export function BankRowsView({ rows }: { rows: NonNullable<ReturnType<BankRows["get"]>> }) {
  return rows.map(({ blueprint: b, open, last }) => {
    const std = b.mode === "standardized";
    const label = (
      <span className="row sc-body-sm">
        <Ico icon={std ? ClipboardCheck : Dumbbell} size={14} />
        {std ? `สอบวัดระดับ ${b.proficiency_level}` : `ฝึกทำ ระดับ ${b.proficiency_level}`} · {b.total_questions} ข้อ{std && b.time_limit_minutes ? ` · ${b.time_limit_minutes} นาที` : ""}
      </span>
    );
    const note = (
      <span className="sc-body-sm sc-muted" style={{ paddingLeft: 22 }}>
        {std ? "ผ่านแล้วได้ระดับนี้" : "ความยากปรับตามคำตอบ เห็นเฉลยทันที ไม่มีผลต่อระดับ"}
        {last && <> · <Link href={`/assessments/bank/${last.id}`}>ครั้งล่าสุด {thDate(last.started_at)}: {last.score_pct}%{std ? (last.passed ? " ผ่าน" : " ยังไม่ผ่าน") : ""}</Link></>}
      </span>
    );
    if (open) return (
      <div key={b.id} className="stack-sm" style={{ gap: 2 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>{label}<Link className="sc-btn sc-btn--primary sc-btn--sm" href={`/assessments/bank/${open.id}`}>ทำต่อ</Link></div>
        {note}
      </div>
    );
    return (
      <ActionForm key={b.id} action={startBankAttemptAction} refreshOnSuccess={false} className="stack-sm" style={{ gap: 2 }}>
        <input type="hidden" name="blueprint_id" value={b.id} />
        <div className="row" style={{ justifyContent: "space-between" }}>
          {label}
          <SubmitButton size="sm" variant={std && !last ? "primary" : "outline"} pendingText="กำลังเตรียม">{last ? "ทำอีกครั้ง" : std ? "เริ่มสอบ" : "เริ่มฝึก"}</SubmitButton>
        </div>
        {note}
        <FormMessage />
      </ActionForm>
    );
  });
}
