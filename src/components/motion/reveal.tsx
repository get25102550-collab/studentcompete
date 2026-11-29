"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Scroll-reveal for in-app pages: elements with [data-reveal] and children of
 * [data-stagger] fade up when they enter the viewport. No-op with reduced motion.
 */
export function RevealOnScroll() {
  const pathname = usePathname();
  useEffect(() => {
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          const el = e.target as HTMLElement;
          el.style.opacity = "1";
          el.style.transform = "none";
          io.unobserve(el);
        }
      }),
      { threshold: 0.08, rootMargin: "0px 0px -40px 0px" },
    );
    const prep = (el: HTMLElement, delay = 0) => {
      if (el.dataset.rv) return;
      el.dataset.rv = "1";
      if (el.getBoundingClientRect().top < window.innerHeight * 0.95) return;
      el.style.opacity = "0";
      el.style.transform = "translateY(14px)";
      el.style.transition = `opacity 480ms cubic-bezier(.2,0,0,1) ${delay}ms, transform 480ms cubic-bezier(.2,0,0,1) ${delay}ms`;
      io.observe(el);
    };
    const scan = () => {
      document.querySelectorAll<HTMLElement>("#main [data-reveal]").forEach((el) => prep(el));
      document.querySelectorAll<HTMLElement>("#main [data-stagger]").forEach((g) =>
        Array.from(g.children).forEach((c, i) => prep(c as HTMLElement, Math.min(i, 8) * 50)));
    };
    scan();
    const mo = new MutationObserver(scan);
    const main = document.getElementById("main");
    if (main) mo.observe(main, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [pathname]);
  return null;
}
