"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Site-wide motion layer (every page except the landing, which has its own).
 *
 * Scroll reveal: [data-reveal], children of [data-stagger], and every card,
 * list row and form section inside <main> fade up as they enter the viewport.
 * Elements already on screen at load are left alone so nothing flickers.
 *
 * Pointer effects (card tilt, spotlight, button ripple) were removed in the
 * redesign: motion is kept for entrances and for answering a person's action.
 *
 * Everything is skipped with prefers-reduced-motion, and content stays visible
 * if JavaScript never runs (styles are only applied from here).
 *
 * Hidden (.rv) content must never be left without an observer, or it stays
 * invisible until a full reload. So the observer fires as soon as any pixel of
 * an element is in view, with no shrunken margin (a ratio threshold never
 * fires for an element many screens tall, such as a long table, and a
 * negative bottom margin never fires for a short element at the very bottom
 * of a page that cannot scroll further), and on route change or unmount every
 * element still waiting is shown at once.
 */
const AUTO = ".sc-card, .list-row, .sc-alert, .kanban-col, table";
const SKIP = ".lp, [data-motion-off], .sc-modal, [role=dialog]";

export function RevealOnScroll() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    let stopped = false;
    const pending = new Set<HTMLElement>();
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target as HTMLElement;
        el.classList.add("rv-in");
        io.unobserve(el);
        pending.delete(el);
        // Drop the inline transition once done so hover transitions are not delayed.
        window.setTimeout(() => { el.classList.remove("rv", "rv-in"); el.style.removeProperty("--rv-delay"); }, 900);
      }),
      { threshold: 0 },
    );
    const prep = (el: HTMLElement, delay = 0) => {
      if (el.dataset.rv || el.closest(SKIP)) return;
      el.dataset.rv = "1";
      // Nested inside something that is already animating in: let the parent carry it.
      if (el.parentElement?.closest(".rv")) return;
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
      el.style.setProperty("--rv-delay", `${delay}ms`);
      el.classList.add("rv");
      pending.add(el);
      io.observe(el);
    };
    const scan = () => {
      const roots = document.querySelectorAll<HTMLElement>("main");
      roots.forEach((root) => {
        root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => prep(el));
        root.querySelectorAll<HTMLElement>("[data-stagger]").forEach((g) =>
          Array.from(g.children).forEach((c, i) => prep(c as HTMLElement, Math.min(i, 8) * 55)));
        root.querySelectorAll<HTMLElement>(AUTO).forEach((el) => {
          const sibs = el.parentElement ? Array.from(el.parentElement.children) : [];
          prep(el, Math.min(Math.max(sibs.indexOf(el), 0), 6) * 45);
        });
      });
    };
    scan();
    let queued = false;
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; if (!stopped) scan(); });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      stopped = true;
      io.disconnect();
      mo.disconnect();
      // Show anything still waiting: nothing will observe it after this.
      pending.forEach((el) => { el.classList.remove("rv", "rv-in"); el.style.removeProperty("--rv-delay"); });
      pending.clear();
    };
  }, [pathname]);

  return null;
}
