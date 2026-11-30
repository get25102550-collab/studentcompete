/** Light / dark / follow the device. Stored in localStorage; applied before first paint. */
export type ThemePref = "light" | "dark" | "system";
export const THEME_STORAGE = "sc-theme";
export const THEME_EVENT = "sc-theme-change";

export function readThemePref(): ThemePref {
  try {
    const v = window.localStorage.getItem(THEME_STORAGE);
    return v === "light" || v === "dark" ? v : "system";
  } catch { return "system"; }
}

export function applyTheme(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
}

export function writeThemePref(pref: ThemePref) {
  try { window.localStorage.setItem(THEME_STORAGE, pref); } catch { /* private mode */ }
  applyTheme(pref);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Runs in <head> so the page never flashes the wrong colours. */
export const THEME_BOOT_SCRIPT = `(function(){try{var v=localStorage.getItem("sc-theme");var d=v==="dark"||(v!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light");window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",function(e){var c=localStorage.getItem("sc-theme");if(c!=="light"&&c!=="dark")document.documentElement.setAttribute("data-theme",e.matches?"dark":"light")})}catch(e){}})();`;
