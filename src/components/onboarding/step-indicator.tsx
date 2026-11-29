import { Fragment } from "react";
import { Check } from "lucide-react";
import { Ico } from "@/components/ui/core";

export function StepIndicator({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="sc-steps" aria-label="ความคืบหน้า">
      {steps.map((s, i) => (
        <Fragment key={i}>
          <li className={"sc-step" + (i < current ? " sc-step--done" : i === current ? " sc-step--current" : "")} aria-current={i === current ? "step" : undefined}>
            <span className="sc-step__n">{i < current ? <Ico icon={Check} size={14} /> : i + 1}</span>
            {s}
            <span className="sc-sr-only">{i < current ? " (เสร็จแล้ว)" : ""}</span>
          </li>
          {i < steps.length - 1 && <li aria-hidden="true" className={"sc-steps__line" + (i < current ? " sc-steps__line--done" : "")} />}
        </Fragment>
      ))}
    </ol>
  );
}
