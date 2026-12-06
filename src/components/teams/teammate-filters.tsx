"use client";
import { useRef, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, MapPin, Search, School, X } from "lucide-react";
import { REGIONS } from "@/lib/geo/thailand";

type Option = { value: string; label: string };

/**
 * Teammate search filters: name, education level, region, province and school.
 * Each dropdown applies as soon as it changes; without JavaScript the form still
 * submits with the button. Picking a region narrows the province list, and the
 * school list only holds places where someone is open to invites.
 */
export function TeammateFilters({ values, provinceCounts, schools }: {
  values: { q: string; edu: string; region: string; province: string; inst: string };
  provinceCounts: Record<string, number>;
  schools: { name: string; count: number }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const form = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();

  const apply = (change?: (fd: FormData) => void) => {
    if (!form.current) return;
    const fd = new FormData(form.current);
    change?.(fd);
    const qs = new URLSearchParams();
    for (const [k, v] of fd) if (typeof v === "string" && v.trim()) qs.set(k, v.trim());
    const s = qs.toString();
    start(() => router.push(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };

  const regionProvinces = values.region ? REGIONS.find((r) => r.id === values.region)?.provinces ?? [] : REGIONS.flatMap((r) => r.provinces);
  const provinceOpts: Option[] = [...regionProvinces].sort((a, b) => a.localeCompare(b, "th"))
    .map((p) => ({ value: p, label: provinceCounts[p] ? `${p} (${provinceCounts[p]})` : p }));
  const schoolOpts: Option[] = schools.map((s) => ({ value: s.name, label: `${s.name} (${s.count})` }));
  if (values.inst && !schools.some((s) => s.name === values.inst)) schoolOpts.unshift({ value: values.inst, label: values.inst });
  const any = !!(values.q || values.edu || values.region || values.province || values.inst);

  return (
    <form ref={form} role="search" className="tm-filters" aria-busy={pending || undefined}
      onSubmit={(e) => { e.preventDefault(); apply(); }}>
      <div className="sc-control tm-filters__q"><Search size={16} aria-hidden="true" /><input name="q" defaultValue={values.q} placeholder="ค้นหาชื่อหรือสถาบัน" aria-label="ค้นหานักเรียน" maxLength={80} /></div>
      <Drop name="edu" label="ระดับการศึกษา" value={values.edu} placeholder="ทุกระดับการศึกษา"
        options={[{ value: "high_school", label: "มัธยม" }, { value: "university", label: "มหาวิทยาลัย" }]}
        onChange={() => apply((fd) => fd.delete("inst"))} />
      <Drop name="region" label="ภาค" value={values.region} placeholder="ทุกภาค" icon={MapPin}
        options={REGIONS.map((r) => ({ value: r.id, label: r.name }))}
        onChange={() => apply((fd) => { fd.delete("province"); fd.delete("inst"); })} />
      <Drop name="province" label="จังหวัด" value={values.province} placeholder="ทุกจังหวัด" icon={MapPin} options={provinceOpts}
        onChange={() => apply((fd) => fd.delete("inst"))} />
      <Drop name="inst" label="มหาวิทยาลัยหรือโรงเรียน" value={values.inst} placeholder={schoolOpts.length ? "ทุกมหาวิทยาลัย/โรงเรียน" : "ยังไม่มีสถานศึกษาในพื้นที่นี้"} icon={School} options={schoolOpts}
        onChange={() => apply()} wide />
      <button type="submit" className="sc-btn sc-btn--secondary sc-btn--sm">ค้นหา</button>
      {any && (
        <button type="button" className="sc-btn sc-btn--ghost sc-btn--sm" onClick={() => { form.current?.reset(); start(() => router.push(pathname, { scroll: false })); }}>
          <X size={14} aria-hidden="true" />ล้างตัวกรอง
        </button>
      )}
    </form>
  );
}

function Drop({ name, label, value, placeholder, options, onChange, icon: Icon, wide }: {
  name: string; label: string; value: string; placeholder: string; options: Option[]; onChange: () => void;
  icon?: typeof MapPin; wide?: boolean;
}) {
  return (
    <div className={`sc-control sc-control--select tm-filters__drop${wide ? " tm-filters__drop--wide" : ""}`}>
      {Icon && <Icon size={16} aria-hidden="true" />}
      {/* key: a new value from the URL (map pin, clear) resets the uncontrolled select. */}
      <select key={value} name={name} defaultValue={value} aria-label={label} onChange={onChange}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </div>
  );
}
