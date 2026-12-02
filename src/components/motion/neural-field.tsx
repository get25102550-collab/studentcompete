"use client";
import { useEffect, useRef } from "react";

/**
 * Decorative neural-network background for night bands: nodes drift slowly,
 * nearby nodes are linked, and now and then a signal travels along a link.
 *
 * Kept cheap on purpose:
 * - starts after the load event and an idle period, so it never competes with first paint;
 * - device pixel ratio capped at 1.5, links batched into 8 strokes a frame,
 *   fewer nodes and 30 fps on small screens;
 * - stops drawing when scrolled out of view or the tab is hidden;
 * - prefers-reduced-motion gets one still frame and no animation loop.
 */
type Node = { x: number; y: number; vx: number; vy: number; r: number; g: boolean };
type Pulse = { a: number; b: number; t: number; speed: number };

const LINK = 180; // px: max distance for a link
const GREEN = "95,174,116";
const SLATE = "150,180,200";

/** variant sets the mask: "hero" softens the centre, "band" the left where page titles sit, "panel" is dimmer all over. */
export function NeuralField({ variant = "hero", className }: { variant?: "hero" | "band" | "panel"; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, visible = true, running = false, last = 0;
    let nodes: Node[] = [];
    const pulses: Pulse[] = [];
    let links: [number, number, number][] = [];

    const seed = () => {
      const area = w * h;
      const count = Math.max(18, Math.min(w < 640 ? 34 : 80, Math.round(area / 11000)));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4,
        r: 1.3 + Math.random() * 1.5, g: Math.random() < 0.45,
      }));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const nw = Math.round(rect.width), nh = Math.round(rect.height);
      if (!nw || !nh) return;
      const first = !w;
      w = nw; h = nh;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (first) seed(); else nodes.forEach((n) => { n.x = Math.min(n.x, w); n.y = Math.min(n.y, h); });
      if (!running) draw();
    };

    // Links are drawn in a few opacity buckets per colour: 8 strokes a frame instead of one per link.
    const BUCKETS = 4;
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      links = [];
      const paths: Path2D[] = Array.from({ length: BUCKETS * 2 }, () => new Path2D());
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > LINK * LINK) continue;
          const o = 1 - Math.sqrt(d2) / LINK;
          links.push([i, j, o]);
          const k = Math.min(BUCKETS - 1, (o * BUCKETS) | 0) + (a.g && b.g ? 0 : BUCKETS);
          paths[k].moveTo(a.x, a.y); paths[k].lineTo(b.x, b.y);
        }
      }
      ctx.lineWidth = 1;
      for (let k = 0; k < paths.length; k++) {
        const level = ((k % BUCKETS) + 0.5) / BUCKETS;
        ctx.strokeStyle = `rgba(${k < BUCKETS ? GREEN : SLATE},${(level * 0.38).toFixed(3)})`;
        ctx.stroke(paths[k]);
      }
      const dots = [new Path2D(), new Path2D()];
      for (const n of nodes) { const d = dots[n.g ? 0 : 1]; d.moveTo(n.x + n.r, n.y); d.arc(n.x, n.y, n.r, 0, Math.PI * 2); }
      ctx.fillStyle = `rgba(${GREEN},0.85)`; ctx.fill(dots[0]);
      ctx.fillStyle = `rgba(${SLATE},0.6)`; ctx.fill(dots[1]);
      for (const p of pulses) {
        const a = nodes[p.a], b = nodes[p.b];
        const x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 7);
        glow.addColorStop(0, `rgba(${GREEN},0.9)`);
        glow.addColorStop(1, `rgba(${GREEN},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      }
    };

    const step = (now: number) => {
      raf = 0;
      if (!running) return;
      if (w < 640 && last && now - last < 30) { raf = requestAnimationFrame(step); return; }
      const dt = Math.min(48, now - (last || now)) / 16.7;
      last = now;
      for (const n of nodes) {
        n.x += n.vx * dt; n.y += n.vy * dt;
        if (n.x < -10) n.x = w + 10; else if (n.x > w + 10) n.x = -10;
        if (n.y < -10) n.y = h + 10; else if (n.y > h + 10) n.y = -10;
      }
      for (let i = pulses.length - 1; i >= 0; i--) {
        pulses[i].t += pulses[i].speed * dt;
        if (pulses[i].t >= 1) pulses.splice(i, 1);
      }
      if (pulses.length < 5 && links.length && Math.random() < 0.05 * dt) {
        const [a, b] = links[(Math.random() * links.length) | 0];
        pulses.push(Math.random() < 0.5 ? { a, b, t: 0, speed: 0.018 } : { a: b, b: a, t: 0, speed: 0.018 });
      }
      draw();
      raf = requestAnimationFrame(step);
    };

    const start = () => {
      if (reduce || running || !visible || document.hidden) return;
      running = true; last = 0;
      raf = requestAnimationFrame(step);
    };
    const stop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };

    const ro = new ResizeObserver(resize);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); });
    const onVis = () => (document.hidden ? stop() : start());

    // Wait until the browser is idle so the first paint and hydration go first.
    const hasIdle = typeof window.requestIdleCallback === "function";
    const init = () => {
      resize();
      ro.observe(canvas);
      io.observe(canvas);
      document.addEventListener("visibilitychange", onVis);
      canvas.dataset.ready = "1";
      start();
    };
    let handle: number | ReturnType<typeof setTimeout> = 0;
    const schedule = () => { handle = hasIdle ? window.requestIdleCallback(init, { timeout: 4000 }) : globalThis.setTimeout(init, 1500); };
    if (document.readyState === "complete") schedule(); else window.addEventListener("load", schedule, { once: true });

    return () => {
      window.removeEventListener("load", schedule);
      if (hasIdle) window.cancelIdleCallback(handle as number); else globalThis.clearTimeout(handle);
      stop(); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} className={`neural-field neural-field--${variant} ${className ?? ""}`} aria-hidden="true" />;
}
