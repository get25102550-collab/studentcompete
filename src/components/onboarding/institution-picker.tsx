"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, GraduationCap, Plus, School, Search, UserPlus } from "lucide-react";
import { Ico } from "@/components/ui/core";

type Item = { name: string; detail: string; kind: "school" | "university" | "added" };

/**
 * School or university field. Opens a list of Thai institutions: browse schools by
 * province or universities, or type to search. When a place is not in the list the
 * student adds it, and others can pick the same name later, so matching stays exact.
 */
export function InstitutionPicker({ defaultValue, id = "institution" }: { defaultValue?: string | null; id?: string }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [found, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [state, setState] = useState<"picked" | "added" | "typing">(defaultValue ? "picked" : "typing");
  const [level, setLevel] = useState<string | null>(null);
  const [province, setProvince] = useState("");
  const [provinces, setProvinces] = useState<string[]>([]);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  // Follow the education level chosen in the same form: schools or universities first.
  useEffect(() => {
    const form = wrap.current?.closest("form");
    if (!form) return;
    const read = () => setLevel((form.querySelector('input[name="education_level"]') as HTMLInputElement | null)?.value ?? null);
    const mo = new MutationObserver(read);
    mo.observe(form, { subtree: true, attributes: true, childList: true });
    read();
    return () => mo.disconnect();
  }, []);

  const query = state === "typing" ? value.trim() : "";
  const university = level === "university";
  // Nothing to show until there is a query, a province, or the student is at university.
  const items = !query && !university && !province ? [] : found;

  useEffect(() => {
    if (!open || provinces.length) return;
    fetch("/api/institutions?provinces=1").then((r) => r.json()).then((d: { provinces: string[] }) => setProvinces(d.provinces)).catch(() => {});
  }, [open, provinces.length]);

  useEffect(() => {
    if (!open) return;
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    else if (!university && province) params.set("province", province);
    if (level) params.set("level", level);
    if (!query && !university && !province) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      fetch(`/api/institutions?${params}`, { signal: ctl.signal })
        .then((r) => r.json()).then((d: { items: Item[] }) => { setItems(d.items); setActive(-1); })
        .catch(() => {}).finally(() => setLoading(false));
    }, query ? 150 : 0);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [query, level, open, province, university]);

  useEffect(() => {
    const h = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const choose = (it: Item) => { setValue(it.name); setState("picked"); setOpen(false); };
  const add = () => { setValue(value.trim().replace(/\s+/g, " ")); setState("added"); setOpen(false); };
  const exact = items.some((i) => i.name.replace(/\s+/g, "") === query.replace(/\s+/g, ""));
  const canAdd = query.length >= 3 && !exact;
  const options = items.length + (canAdd ? 1 : 0);

  return (
    <div ref={wrap} className="inst-picker">
      <div className="sc-control">
        <Ico icon={Search} size={16} />
        <input ref={input} id={id} name="institution" value={value} maxLength={160} autoComplete="off" role="combobox"
          aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          placeholder={university ? "พิมพ์หรือเลือกมหาวิทยาลัย" : "พิมพ์ชื่อโรงเรียน หรือเลือกจังหวัดเพื่อดูรายชื่อ"}
          onChange={(e) => { setValue(e.target.value); setState("typing"); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (!open) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(options - 1, a + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            else if (e.key === "Enter" && active >= 0) { e.preventDefault(); if (active < items.length) choose(items[active]); else add(); }
            else if (e.key === "Escape") setOpen(false);
          }} />
        <button type="button" className="inst-picker__toggle" aria-label={open ? "ปิดรายชื่อ" : "เปิดรายชื่อ"} tabIndex={-1}
          onClick={() => { setOpen(!open); input.current?.focus(); }}>
          <Ico icon={ChevronDown} size={16} />
        </button>
      </div>
      {open && (
        <div className="sc-menu inst-picker__panel" data-pop>
          {!university && !query && (
            <div className="inst-picker__filter">
              <label htmlFor={`${listId}-prov`} className="sc-body-sm sc-muted">ดูรายชื่อโรงเรียนในจังหวัด</label>
              <div className="sc-control sc-control--select">
                <select id={`${listId}-prov`} value={province} onChange={(e) => setProvince(e.target.value)}>
                  <option value="">เลือกจังหวัด</option>
                  {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            </div>
          )}
          <ul id={listId} role="listbox" className="inst-picker__list">
            {items.map((it, i) => (
              <li key={`${it.kind}-${it.name}-${it.detail}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                className="sc-menu__item inst-picker__opt" onMouseDown={(e) => { e.preventDefault(); choose(it); }} onMouseEnter={() => setActive(i)}>
                <Ico icon={it.kind === "university" ? GraduationCap : it.kind === "added" ? UserPlus : School} size={16} />
                <span style={{ minWidth: 0 }}>
                  <span className="inst-picker__name">{it.name}</span>
                  {it.detail && <span className="inst-picker__detail">{it.kind === "school" ? `จ.${it.detail}` : it.detail}</span>}
                </span>
              </li>
            ))}
            {!items.length && !loading && (
              <li className="inst-picker__empty">
                {query ? "ไม่พบในรายการ" : university ? "กำลังโหลดรายชื่อมหาวิทยาลัย" : "พิมพ์ชื่อโรงเรียน หรือเลือกจังหวัดด้านบนเพื่อดูรายชื่อทั้งหมด"}
              </li>
            )}
            {loading && !items.length && <li className="inst-picker__empty">กำลังค้นหา…</li>}
          </ul>
          {query.length > 0 && (
            <div className="inst-picker__add">
              {canAdd ? (
                <button type="button" id={`${listId}-${items.length}`} className={`inst-picker__addbtn${active === items.length ? " is-active" : ""}`}
                  onMouseDown={(e) => { e.preventDefault(); add(); }}>
                  <Ico icon={Plus} size={16} />
                  <span>ไม่มีในรายการ? <strong>เพิ่ม “{query}”</strong></span>
                </button>
              ) : (
                <span className="sc-body-sm sc-muted">พิมพ์ชื่อเต็มอย่างน้อย 3 ตัวอักษร ถ้าต้องการเพิ่มสถาบันที่ไม่มีในรายการ</span>
              )}
            </div>
          )}
        </div>
      )}
      {state === "added" && (
        <p className="sc-field__hint" style={{ margin: "4px 0 0" }}>เพิ่ม “{value}” แล้ว เมื่อบันทึก นักเรียนคนอื่นจะค้นหาและเลือกชื่อนี้ได้ ตรวจตัวสะกดให้ตรงกับชื่อทางการ</p>
      )}
      {state === "typing" && value.trim().length > 1 && !open && (
        <p className="sc-field__hint" style={{ margin: "4px 0 0" }}>ยังไม่ได้เลือกจากรายการ เปิดรายชื่อเพื่อเลือก หรือกด “เพิ่ม” ถ้าไม่มีในรายการ</p>
      )}
    </div>
  );
}
