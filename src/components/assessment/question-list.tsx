"use client";
import { useEffect, useState } from "react";
import { useFormResult } from "@/components/ui/forms";
import { ProgressBar } from "@/components/ui/feedback";

type Q = { id: number; kind: string; prompt: string; code: string | null; options: { id: string; text: string }[] };

export function QuestionList({ questions, startedAt, minutes }: { questions: Q[]; startedAt: string; minutes: number | null }) {
  const [answered, setAnswered] = useState<Record<number, string>>({});
  const [now, setNow] = useState<number | null>(null);
  const s = useFormResult();
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  const elapsed = now ? Math.floor((now - new Date(startedAt).getTime()) / 60000) : 0;
  const count = Object.keys(answered).length;
  return (
    <>
      <div className="sc-card sc-card--compact" style={{ position: "sticky", top: 72, zIndex: 5 }}>
        <ProgressBar label={`ตอบแล้ว ${count} จาก ${questions.length} ข้อ`} value={count} max={questions.length} valueText={minutes ? `${elapsed} / ${minutes} นาที` : undefined} size="sm" />
      </div>
      {questions.map((q, i) => {
        const err = s.fieldErrors?.[`q_${q.id}`];
        return (
          <fieldset key={q.id} className="sc-card" style={{ gap: 14, borderColor: err ? "var(--color-error)" : undefined }} data-reveal>
            <legend className="sc-sr-only">ข้อ {i + 1}</legend>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="sc-overline">ข้อ {i + 1} · {q.kind === "knowledge" ? "ความรู้" : "การประยุกต์"}</span>
            </div>
            <p style={{ margin: 0, fontWeight: 600, fontSize: 16, color: "var(--color-text-heading)" }}>{q.prompt}</p>
            {q.code && <pre className="code-block">{q.code}</pre>}
            <div className="stack-sm" role="radiogroup">
              {q.options.map((o) => (
                <label key={o.id} className="option-row">
                  <input type="radio" name={`q_${q.id}`} value={o.id} onChange={() => setAnswered((a) => ({ ...a, [q.id]: o.id }))} />
                  <span><strong style={{ marginRight: 8 }}>{o.id.toUpperCase()}.</strong>{o.text}</span>
                </label>
              ))}
            </div>
            {err && <p className="sc-msg sc-msg--error" style={{ margin: 0 }}>{err}</p>}
          </fieldset>
        );
      })}
    </>
  );
}
