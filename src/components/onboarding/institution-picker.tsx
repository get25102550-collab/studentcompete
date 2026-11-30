"use client";
import { useEffect, useId, useRef, useState } from "react";
import { GraduationCap, School, Search } from "lucide-react";
import { Ico } from "@/components/ui/core";

type Item = { name: string; detail: string; kind: "school" | "university" };

/**
 * Search-and-pick field for the school or university. Suggestions come from the
 * list of Thai institutions, so everyone at the same place gets the same name.
 * A name that is not in the list can still be typed and saved.
 */
export function InstitutionPicker({ defaultValue, id = "institution", invalid }: { defaultValue?: string | null; id?: string; invalid?: boolean }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [picked, setPicked] = useState(!!defaultValue);
  const [level, setLevel] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = useId();

  // Follow the education level chosen in the same form, to put schools or universities first.
  useEffect(() => {
    const form = wrap.current?.closest("form");
    if (!form) return;
    const read = () => setLevel((form.querySelector('input[name="education_level"]') as HTMLInputElement | null)?.value ?? null);
    const mo = new MutationObserver(read);
    mo.observe(form, { subtree: true, attributes: true, childList: true });
    read();
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (!open || q.length < 1) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/institutions?q=${encodeURIComponent(q)}${level ? `&level=${level}` : ""}`, { signal: ctl.signal })
        .then((r) => r.json()).then((d: { items: Item[] }) => { setItems(d.items); setActive(-1); }).catch(() => {});
    }, 150);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [value, level, open]);

  useEffect(() => {
    const h = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const choose = (it: Item) => { setValue(it.name); setPicked(true); setOpen(false); };
  const shown = open && value.trim().length > 0;

  return (
    <div ref={wrap} className="inst-picker">
      <div className={`sc-control${invalid ? " sc-control--invalid" : ""}`}>
        <Ico icon={Search} size={16} />
        <input id={id} name="institution" value={value} maxLength={160} autoComplete="off" role="combobox"
          aria-expanded={shown} aria-controls={listId} aria-autocomplete="list" aria-invalid={invalid || undefined}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          placeholder="พิมพ์ชื่อโรงเรียนหรือมหาวิทยาลัย แล้วเลือกจากรายการ"
          onChange={(e) => { setValue(e.target.value); setPicked(false); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (!shown || !items.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            else if (e.key === "Enter" && active >= 0) { e.preventDefault(); choose(items[active]); }
            else if (e.key === "Escape") setOpen(false);
          }} />
      </div>
      {shown && (
        <ul id={listId} role="listbox" className="sc-menu inst-picker__list" data-pop>
          {items.map((it, i) => (
            <li key={`${it.name}-${it.detail}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              className="sc-menu__item inst-picker__opt" onMouseDown={(e) => { e.preventDefault(); choose(it); }} onMouseEnter={() => setActive(i)}>
              <Ico icon={it.kind === "university" ? GraduationCap : School} size={16} />
              <span style={{ minWidth: 0 }}>
                <span className="inst-picker__name">{it.name}</span>
                {it.detail && <span className="inst-picker__detail">{it.kind === "school" ? `จ.${it.detail}` : it.detail}</span>}
              </span>
            </li>
          ))}
          {!items.length && <li className="inst-picker__empty">ไม่พบในรายการ ตรวจตัวสะกดอีกครั้ง หรือใช้ชื่อที่พิมพ์ไว้ได้เลย</li>}
        </ul>
      )}
      {!picked && value.trim().length > 1 && !shown && (
        <p className="sc-field__hint" style={{ margin: "4px 0 0" }}>ชื่อนี้ไม่ได้เลือกจากรายการ ถ้ามีในรายการ ให้เลือกจากรายการเพื่อให้ระบบจับคู่เพื่อนร่วมทีมจากสถาบันเดียวกันได้แม่นยำ</p>
      )}
    </div>
  );
}
