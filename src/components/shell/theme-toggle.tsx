"use client";
import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Ico } from "@/components/ui/core";
import { readThemePref, THEME_EVENT, writeThemePref, type ThemePref } from "@/lib/theme";

function subscribe(cb: () => void) {
  window.addEventListener(THEME_EVENT, cb);
  return () => window.removeEventListener(THEME_EVENT, cb);
}
const useThemePref = () => useSyncExternalStore(subscribe, readThemePref, () => "system" as ThemePref);

const NEXT: Record<ThemePref, ThemePref> = { light: "dark", dark: "system", system: "light" };
const LABEL: Record<ThemePref, string> = { light: "โหมดสว่าง", dark: "โหมดมืด", system: "ตามอุปกรณ์" };
const ICON = { light: Sun, dark: Moon, system: Monitor };

/** Icon button: light → dark → follow device. */
export function ThemeToggle({ className }: { className?: string }) {
  const pref = useThemePref();
  return (
    <button type="button" className={`sc-btn sc-btn--ghost sc-iconbtn ${className ?? ""}`} onClick={() => writeThemePref(NEXT[pref])}
      aria-label={`ธีม: ${LABEL[pref]} (กดเพื่อเปลี่ยนเป็น${LABEL[NEXT[pref]]})`} title={`ธีม: ${LABEL[pref]}`}>
      <Ico icon={ICON[pref]} size={20} />
    </button>
  );
}

/** Three-way choice, for menus and settings. */
export function ThemeChoice() {
  const pref = useThemePref();
  return (
    <div className="theme-choice" role="radiogroup" aria-label="ธีมสี">
      {(["light", "dark", "system"] as const).map((p) => (
        <button key={p} type="button" role="radio" aria-checked={pref === p} className="theme-choice__opt" onClick={() => writeThemePref(p)}>
          <Ico icon={ICON[p]} size={16} />{LABEL[p]}
        </button>
      ))}
    </div>
  );
}
