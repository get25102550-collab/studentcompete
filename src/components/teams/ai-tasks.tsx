"use client";
import { useState, useTransition } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/core";
import { FieldMessage } from "@/components/ui/forms";
import { AiBadge, AiDisclaimer } from "@/components/ai/ai-notice";
import type { SuggestState } from "@/app/(app)/teams/actions";

type Task = NonNullable<SuggestState["tasks"]>[number];

export function AiTaskSuggestions({ teamId, suggest, add }: {
  teamId: string; suggest: (teamId: string) => Promise<SuggestState>; add: (fd: FormData) => Promise<void>;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<SuggestState>({});
  const [added, setAdded] = useState<string[]>([]);
  return (
    <div className="stack-sm">
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Button variant="outline" size="sm" icon={Sparkles} loading={pending} disabled={pending}
          onClick={() => start(async () => setState(await suggest(teamId)))}>{pending ? "AI กำลังแบ่งงาน" : "ให้ AI ช่วยแบ่งงาน"}</Button>
        {state.tasks && <AiBadge>ข้อเสนอจาก AI</AiBadge>}
      </div>
      {state.error && <FieldMessage tone="warning">{state.error}</FieldMessage>}
      {state.tasks && (
        <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: 0 }} data-stagger>
          {state.tasks.map((t: Task) => (
            <li key={t.title} className="sc-card sc-card--compact" style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "flex-start" }}>
              <div className="stack-sm" style={{ gap: 2 }}>
                <strong className="sc-body-sm">{t.title}</strong>
                {t.detail && <span className="sc-body-sm sc-secondary">{t.detail}</span>}
              </div>
              <form action={async (fd) => { await add(fd); setAdded((a) => [...a, t.title]); }}>
                <input type="hidden" name="team_id" value={teamId} />
                <input type="hidden" name="title" value={t.title.slice(0, 160)} />
                <input type="hidden" name="description" value={t.detail.slice(0, 2000)} />
                <Button type="submit" size="sm" variant={added.includes(t.title) ? "ghost" : "secondary"} icon={Plus} disabled={added.includes(t.title)}>
                  {added.includes(t.title) ? "เพิ่มแล้ว" : "เพิ่มเป็นงาน"}
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {state.tasks && <AiDisclaimer />}
    </div>
  );
}
