"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/core";
import { FieldMessage } from "@/components/ui/forms";
import { Sparkles } from "@/components/ui/icons";
import type { ActionState } from "@/lib/action";

/** "แก้ตาม AI": writes what the AI read from the poster/links into the competition. */
export function FixButton({ action, children, variant = "outline" }: { action: () => Promise<ActionState>; children: React.ReactNode; variant?: "outline" | "primary" | "ghost" }) {
  const router = useRouter();
  const [state, run, pending] = useActionState(async () => action(), {} as ActionState);
  useEffect(() => { if (state.ok) router.refresh(); }, [state, router]);
  return (
    <div className="stack-sm" style={{ alignItems: "flex-start", gap: 4 }}>
      <form action={run}><Button type="submit" size="sm" variant={variant} icon={Sparkles} loading={pending} disabled={pending}>{pending ? "กำลังแก้" : children}</Button></form>
      {state.error && <FieldMessage tone="warning">{state.error}</FieldMessage>}
      {state.ok && state.message && <FieldMessage tone="success">{state.message}</FieldMessage>}
    </div>
  );
}
