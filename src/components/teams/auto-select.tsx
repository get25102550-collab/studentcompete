"use client";
import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";

/** A select that submits its parent form as soon as the value changes (no-JS users get a fallback button). */
export function AutoSelect({ options, ...rest }: ComponentProps<"select"> & { options: { value: string; label: string }[] }) {
  const { pending } = useFormStatus();
  return (
    <>
      <select className="mini-select" disabled={pending} onChange={(e) => e.currentTarget.form?.requestSubmit()} {...rest}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <noscript><button type="submit" className="sc-btn sc-btn--ghost sc-btn--sm">อัปเดต</button></noscript>
    </>
  );
}
