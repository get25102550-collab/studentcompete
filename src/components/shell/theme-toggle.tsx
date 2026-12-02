"use client";
import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Ico } from "@/components/ui/core";
import { readThemePref, THEME_EVENT, writeThemePref, type ThemePref } from "@/lib/theme";
import { LOCALE_EVENT, readClientLocale, type Locale } from "@/lib/i18n/locale";

function subscribe(cb: () => void) {
  window.addEventListener(THEME_EVENT, cb);
  return () => window.removeEventListener(THEME_EVENT, cb);
}
const useThemePref = () => useSyncExternalStore(subscribe, readThemePref, () => "system" as ThemePref);
function subscribeLocale(cb: () => void) {
  window.addEventListener(LOCALE_EVENT, cb);
  return () => window.removeEventListener(LOCALE_EVENT, cb);
}
// The landing page switches language without a reload and is not run through the
// page translator, so the toggle's own labels follow the chosen language here.
const useLocale = () => useSyncExternalStore(subscribeLocale, readClientLocale, () => "th" as Locale);

const NEXT: Record<ThemePref, ThemePref> = { light: "dark", dark: "system", system: "light" };
const LABEL: Record<ThemePref, string> = { light: "โหมดสว่าง", dark: "โหมดมืด", system: "ตามอุปกรณ์" };
const LABEL_EN: Record<ThemePref, string> = { light: "Light", dark: "Dark", system: "Device" };
const ICON = { light: Sun, dark: Moon, system: Monitor };

/** Icon button: light → dark → follow device. */
export function ThemeToggle({ className }: { className?: string }) {
  const pref = useThemePref();
  const en = useLocale() === "en";
  const L = en ? LABEL_EN : LABEL;
  return (
    <button type="button" className={`sc-btn sc-btn--ghost sc-iconbtn ${className ?? ""}`} onClick={() => writeThemePref(NEXT[pref])}
      aria-label={en ? `Theme: ${L[pref]} (press to switch to ${L[NEXT[pref]]})` : `ธีม: ${L[pref]} (กดเพื่อเปลี่ยนเป็น${L[NEXT[pref]]})`} title={en ? `Theme: ${L[pref]}` : `ธีม: ${L[pref]}`}>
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
