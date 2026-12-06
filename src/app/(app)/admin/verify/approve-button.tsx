"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/core";
import { FieldMessage } from "@/components/ui/forms";
import { Check, X } from "@/components/ui/icons";
import type { ActionState } from "@/lib/action";

/** Approve (or undo) a competition's data on /admin/verify. Approved items are never checked by the AI again. */
export function ApproveButton({ action, approved }: { action: () => Promise<ActionState>; approved: boolean }) {
  const router = useRouter();
  const [state, run, pending] = useActionState(async () => action(), {} as ActionState);
  useEffect(() => { if (state.ok) router.refresh(); }, [state, router]);
  return (
    <div className="stack-sm" style={{ alignItems: "flex-start" }}>
      <form action={run}>
        <Button type="submit" size="sm" variant={approved ? "ghost" : "primary"} icon={approved ? X : Check} loading={pending} disabled={pending}>
          {approved ? "ยกเลิกอนุมัติ" : "อนุมัติ ข้อมูลถูกต้องแล้ว"}
        </Button>
      </form>
      {state.error && <FieldMessage tone="warning">{state.error}</FieldMessage>}
    </div>
  );
}
