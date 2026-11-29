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
 * Interaction: cards follow the pointer with a soft spotlight and a slight
 * tilt; buttons get a click ripple from the press point.
 *
 * Everything is skipped with prefers-reduced-motion, and content stays visible
 * if JavaScript never runs (styles are only applied from here).
 */
const AUTO = ".sc-card, .list-row, .sc-alert, .kanban-col, table";
const SKIP = ".lp, [data-motion-off], .sc-modal, [role=dialog]";
const TILT = ".sc-card--interactive, .sc-comp";
const GLOW = ".sc-card, .sc-comp";

export function RevealOnScroll() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target as HTMLElement;
        el.classList.add("rv-in");
        io.unobserve(el);
        // Drop the inline transition once done so hover transitions are not delayed.
        window.setTimeout(() => { el.classList.remove("rv", "rv-in"); el.style.removeProperty("--rv-delay"); }, 900);
      }),
      { threshold: 0.06, rootMargin: "0px 0px -32px 0px" },
    );
    const prep = (el: HTMLElement, delay = 0) => {
      if (el.dataset.rv || el.closest(SKIP)) return;
      el.dataset.rv = "1";
      // Nested inside something that is already animating in: let the parent carry it.
      if (el.parentElement?.closest(".rv")) return;
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
      el.style.setProperty("--rv-delay", `${delay}ms`);
      el.classList.add("rv");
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
      requestAnimationFrame(() => { queued = false; scan(); });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [pathname]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let current: HTMLElement | null = null;
    let raf = 0;

    const onMove = (ev: PointerEvent) => {
      if (!fine) return;
      const t = ev.target as Element | null;
      const card = t?.closest<HTMLElement>(GLOW) ?? null;
      if (card && card.closest(SKIP)) return;
      if (current && current !== card) reset(current);
      current = card;
      if (!card) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width;
        const y = (ev.clientY - r.top) / r.height;
        card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        card.classList.add("is-lit");
        if (card.matches(TILT)) {
          card.style.setProperty("--tilt-x", `${((0.5 - y) * 4).toFixed(2)}deg`);
          card.style.setProperty("--tilt-y", `${((x - 0.5) * 5).toFixed(2)}deg`);
        }
      });
    };
    const reset = (el: HTMLElement) => {
      el.classList.remove("is-lit");
      el.style.removeProperty("--tilt-x");
      el.style.removeProperty("--tilt-y");
    };
    const onLeave = () => { if (current) reset(current); current = null; };

    const onDown = (ev: PointerEvent) => {
      const btn = (ev.target as Element | null)?.closest<HTMLElement>(".sc-btn");
      if (!btn || btn.closest(".lp") || btn.matches(":disabled, [aria-disabled=true]")) return;
      const r = btn.getBoundingClientRect();
      btn.style.setProperty("--rip-x", `${ev.clientX - r.left}px`);
      btn.style.setProperty("--rip-y", `${ev.clientY - r.top}px`);
      btn.classList.remove("is-rippling");
      void btn.offsetWidth; // restart the animation
      btn.classList.add("is-rippling");
      window.setTimeout(() => btn.classList.remove("is-rippling"), 600);
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("pointerdown", onDown);
      cancelAnimationFrame(raf);
    };
  }, []);

  return null;
}
