"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Thin top progress bar that appears the moment an internal link is clicked or
 * a form is submitted, and finishes when the new route has rendered. Gives
 * instant feedback while the server renders the next page.
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const timer = useRef<number | undefined>(undefined);

  // Route changed: finish the bar.
  useEffect(() => {
    const id = window.setTimeout(() => setState((s) => (s === "loading" ? "done" : s)), 0);
    return () => window.clearTimeout(id);
  }, [pathname, search]);

  useEffect(() => {
    if (state !== "done") return;
    const id = window.setTimeout(() => setState("idle"), 250);
    return () => window.clearTimeout(id);
  }, [state]);

  useEffect(() => {
    const start = () => {
      window.clearTimeout(timer.current);
      setState("loading");
      // Safety: never leave the bar stuck (e.g. a download link or a failed request).
      timer.current = window.setTimeout(() => setState("done"), 12000);
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      start();
    };
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement | null;
      if (form?.method?.toLowerCase() === "get" && !form.action) return;
      start();
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.clearTimeout(timer.current);
    };
  }, []);

  return <div className={`nav-progress nav-progress--${state}`} aria-hidden="true" />;
}
