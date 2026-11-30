"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/core";
import { FieldMessage } from "@/components/ui/forms";
import type { ActionState } from "@/lib/action";

/** Runs an AI server action; shows an honest error if the AI call failed. */
export function AiButton({ action, children, variant = "outline", size = "sm" }: {
  action: () => Promise<ActionState>; children: React.ReactNode; variant?: "outline" | "primary" | "ghost" | "secondary"; size?: "sm" | "md";
}) {
  const router = useRouter();
  const [state, run, pending] = useActionState(async () => action(), {} as ActionState);
  useEffect(() => { if (state.ok) router.refresh(); }, [state, router]);
  return (
    <div className="stack-sm" style={{ alignItems: "flex-start" }}>
      <form action={run}><Button type="submit" variant={variant} size={size} icon={Sparkles} loading={pending} disabled={pending}>{pending ? "AI กำลังวิเคราะห์" : children}</Button></form>
      {state.error && <FieldMessage tone="warning">{state.error}</FieldMessage>}
      {state.ok && state.message && <FieldMessage tone="success">{state.message}</FieldMessage>}
    </div>
  );
}
