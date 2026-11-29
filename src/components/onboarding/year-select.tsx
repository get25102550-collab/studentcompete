"use client";
import { useEffect, useRef, useState } from "react";
import { Select } from "@/components/ui/forms";
import { yearOptions } from "@/lib/options";

/** Year options follow the education level chosen in the same form. */
export function YearSelect({ defaultLevel, defaultYear }: { defaultLevel: "high_school" | "university" | null; defaultYear: number | null }) {
  const [level, setLevel] = useState(defaultLevel);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const read = () => {
      const v = (form.querySelector('input[name="education_level"]') as HTMLInputElement | null)?.value;
      setLevel(v === "high_school" || v === "university" ? v : null);
    };
    const mo = new MutationObserver(read);
    mo.observe(form, { subtree: true, childList: true, attributes: true });
    read();
    return () => mo.disconnect();
  }, []);
  return (
    <span ref={ref} style={{ display: "contents" }}>
      <Select id="academic_year" name="academic_year" placeholder="เลือกชั้นปี" defaultValue={defaultYear ?? ""} options={yearOptions(level)} />
    </span>
  );
}
