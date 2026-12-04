/** Shared by server and client. The choice lives in a cookie (and localStorage for the landing page). */
export type Locale = "th" | "en";
export const LOCALE_COOKIE = "sc_lang";
export const LOCALE_STORAGE = "sc-lang";
export const LOCALE_EVENT = "sc-lang-change";

export function readClientLocale(): Locale {
  if (typeof document === "undefined") return "th";
  const m = document.cookie.match(/(?:^|;\s*)sc_lang=(th|en)/);
  if (m) return m[1] as Locale;
  try { return window.localStorage.getItem(LOCALE_STORAGE) === "en" ? "en" : "th"; } catch { return "th"; }
}

/** Remember the choice for every page (cookie) and the landing page (localStorage). */
export function writeClientLocale(l: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
  try { window.localStorage.setItem(LOCALE_STORAGE, l); } catch { /* private mode */ }
  // Keep <html> in step for pages that switch without a reload. Mark English as ready
  // first so the "hide until translated" rule doesn't blank a page that is already showing.
  const h = document.documentElement;
  h.setAttribute("data-i18n-ready", "");
  h.lang = l;
  h.setAttribute("data-locale", l);
  window.dispatchEvent(new Event(LOCALE_EVENT));
}

/** Runs in <head> before first paint: sets <html lang> and hides the page until English text is in place. */
export const LOCALE_BOOT_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|;\\s*)sc_lang=(th|en)/);var l=m?m[1]:(localStorage.getItem("sc-lang")==="en"?"en":"th");if(!m&&l==="en"){document.cookie="sc_lang=en; path=/; max-age=31536000; samesite=lax"}var h=document.documentElement;h.lang=l;h.setAttribute("data-locale",l);if(l==="en"){setTimeout(function(){h.setAttribute("data-i18n-ready","")},1500)}}catch(e){}})();`;
