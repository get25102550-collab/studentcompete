"use client";
import { useSyncExternalStore } from "react";
import { Languages } from "@/components/ui/icons";
import { LOCALE_EVENT, readClientLocale, writeClientLocale, type Locale } from "@/lib/i18n/locale";

function subscribe(cb: () => void) {
  window.addEventListener(LOCALE_EVENT, cb);
  return () => window.removeEventListener(LOCALE_EVENT, cb);
}

/** ไทย / EN toggle. Reloads so every part of the page (and AI answers) uses the new language. */
export function LanguageSwitch({ className, compact }: { className?: string; compact?: boolean }) {
  const lang = useSyncExternalStore(subscribe, readClientLocale, () => "th" as Locale);
  const next: Locale = lang === "en" ? "th" : "en";
  return (
    <button type="button" data-no-translate className={`sc-btn sc-btn--ghost sc-btn--sm lang-switch ${className ?? ""}`}
      // The accessible name starts with the visible text (TH / EN) so voice control users can say what they see.
      aria-label={compact ? (lang === "en" ? "TH, เปลี่ยนเป็นภาษาไทย" : "EN, Switch to English") : (lang === "en" ? "เปลี่ยนเป็นภาษาไทย" : "Switch to English")} title={lang === "en" ? "ภาษาไทย" : "English"}
      onClick={() => { writeClientLocale(next); window.location.reload(); }}>
      <Languages size={16} aria-hidden />
      {compact ? (lang === "en" ? "TH" : "EN") : (lang === "en" ? "ภาษาไทย" : "English")}
    </button>
  );
}
