"use client";
import { useEffect, useRef } from "react";

/**
 * Decorative neural-network background for night areas: nodes drift, nearby
 * nodes are linked, and now and then a signal travels along a link.
 *
 * Two kinds of field:
 * - a local field lives inside its own canvas (landing hero, footer, 404...);
 * - a shared field (`shared`) lives in viewport coordinates and every shared
 *   canvas on the page shows its own window onto the same network. The app
 *   sidebar and the app page header use this, so links cross the seam between
 *   them as one network.
 *
 * Kept cheap on purpose:
 * - starts after the load event and an idle period, so it never competes with first paint;
 * - device pixel ratio capped at 1.5, links batched into 8 strokes per canvas a frame,
 *   fewer nodes and 30 fps on small screens;
 * - stops when no canvas of a field is on screen or the tab is hidden;
 * - prefers-reduced-motion gets one still frame and no animation loop.
 */
type Node = { x: number; y: number; vx: number; vy: number; r: number; g: boolean };
type Pulse = { a: number; b: number; t: number; speed: number };
type Surface = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; w: number; h: number; visible: boolean };

const LINK = 180; // px: max distance for a link
const GREEN = "95,174,116";
const SLATE = "150,180,200";
const BUCKETS = 4;

class Field {
  nodes: Node[] = [];
  pulses: Pulse[] = [];
  links: [number, number, number][] = [];
  surfaces = new Set<Surface>();
  w = 0; h = 0;
  raf = 0; running = false; last = 0;
  readonly reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(readonly shared: boolean) {}

  /** World size: the viewport for a shared field, the canvas for a local one. */
  setSize(w: number, h: number) {
    if (!w || !h) return;
    if (!this.w) { this.w = w; this.h = h; this.seed(); return; }
    const sx = w / this.w, sy = h / this.h;
    for (const n of this.nodes) { n.x *= sx; n.y *= sy; }
    this.w = w; this.h = h;
  }

  seed() {
    const count = Math.max(18, Math.min(this.w < 640 ? 34 : 80, Math.round((this.w * this.h) / 11000)));
    this.nodes = Array.from({ length: count }, () => ({
      x: Math.random() * this.w, y: Math.random() * this.h,
      vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4,
      r: 1.3 + Math.random() * 1.5, g: Math.random() < 0.45,
    }));
  }

  computeLinks() {
    const { nodes } = this;
    this.links = [];
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= LINK * LINK) this.links.push([i, j, 1 - Math.sqrt(d2) / LINK]);
      }
    }
  }

  drawSurface(s: Surface) {
    const { ctx } = s;
    let ox = 0, oy = 0;
    if (this.shared) { const r = s.canvas.getBoundingClientRect(); ox = r.left; oy = r.top; }
    const x0 = ox - 8, y0 = oy - 8, x1 = ox + s.w + 8, y1 = oy + s.h + 8;
    ctx.save();
    ctx.clearRect(0, 0, s.w, s.h);
    ctx.translate(-ox, -oy);
    const paths: Path2D[] = Array.from({ length: BUCKETS * 2 }, () => new Path2D());
    for (const [i, j, o] of this.links) {
      const a = this.nodes[i], b = this.nodes[j];
      // Skip links whose bounding box misses this canvas.
      if (Math.max(a.x, b.x) < x0 || Math.min(a.x, b.x) > x1 || Math.max(a.y, b.y) < y0 || Math.min(a.y, b.y) > y1) continue;
      const k = Math.min(BUCKETS - 1, (o * BUCKETS) | 0) + (a.g && b.g ? 0 : BUCKETS);
      paths[k].moveTo(a.x, a.y); paths[k].lineTo(b.x, b.y);
    }
    ctx.lineWidth = 1;
    for (let k = 0; k < paths.length; k++) {
      ctx.strokeStyle = `rgba(${k < BUCKETS ? GREEN : SLATE},${((((k % BUCKETS) + 0.5) / BUCKETS) * 0.38).toFixed(3)})`;
      ctx.stroke(paths[k]);
    }
    const dots = [new Path2D(), new Path2D()];
    for (const n of this.nodes) {
      if (n.x < x0 || n.x > x1 || n.y < y0 || n.y > y1) continue;
      const d = dots[n.g ? 0 : 1]; d.moveTo(n.x + n.r, n.y); d.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    }
    ctx.fillStyle = `rgba(${GREEN},0.85)`; ctx.fill(dots[0]);
    ctx.fillStyle = `rgba(${SLATE},0.6)`; ctx.fill(dots[1]);
    for (const p of this.pulses) {
      const a = this.nodes[p.a], b = this.nodes[p.b];
      const x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 7);
      glow.addColorStop(0, `rgba(${GREEN},0.9)`);
      glow.addColorStop(1, `rgba(${GREEN},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawAll() {
    this.computeLinks();
    for (const s of this.surfaces) if (s.visible && s.w && s.h) this.drawSurface(s);
  }

  step = (now: number) => {
    this.raf = 0;
    if (!this.running) return;
    if (this.w < 640 && this.last && now - this.last < 30) { this.raf = requestAnimationFrame(this.step); return; }
    const dt = Math.min(48, now - (this.last || now)) / 16.7;
    this.last = now;
    const { w, h } = this;
    for (const n of this.nodes) {
      n.x += n.vx * dt; n.y += n.vy * dt;
      if (n.x < -10) n.x = w + 10; else if (n.x > w + 10) n.x = -10;
      if (n.y < -10) n.y = h + 10; else if (n.y > h + 10) n.y = -10;
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      this.pulses[i].t += this.pulses[i].speed * dt;
      if (this.pulses[i].t >= 1) this.pulses.splice(i, 1);
    }
    const maxPulses = this.shared ? 8 : 5;
    if (this.pulses.length < maxPulses && this.links.length && Math.random() < (this.shared ? 0.08 : 0.05) * dt) {
      const [a, b] = this.links[(Math.random() * this.links.length) | 0];
      this.pulses.push(Math.random() < 0.5 ? { a, b, t: 0, speed: 0.018 } : { a: b, b: a, t: 0, speed: 0.018 });
    }
    this.drawAll();
    this.raf = requestAnimationFrame(this.step);
  };

  update() {
    const want = !this.reduce && !document.hidden && [...this.surfaces].some((s) => s.visible);
    if (want && !this.running) { this.running = true; this.last = 0; this.raf = requestAnimationFrame(this.step); }
    else if (!want && this.running) { this.running = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
    if (!this.running) this.drawAll(); // still frame (reduced motion, or a canvas that just appeared)
  }
}

let sharedField: Field | null = null;
function getShared() {
  if (!sharedField) {
    const f = (sharedField = new Field(true));
    f.setSize(window.innerWidth, window.innerHeight);
    window.addEventListener("resize", () => { f.setSize(window.innerWidth, window.innerHeight); f.update(); }, { passive: true });
    document.addEventListener("visibilitychange", () => f.update());
  }
  return sharedField;
}

/**
 * variant sets the mask: "hero" softens the centre, "band" the left where page titles sit,
 * "panel" is dimmer all over. `shared` joins the page-wide network (see above).
 */
export function NeuralField({ variant = "hero", shared = false, className }: { variant?: "hero" | "band" | "panel"; shared?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let field: Field | null = null;
    const surface: Surface = { canvas, ctx, w: 0, h: 0, visible: false };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.round(rect.width), h = Math.round(rect.height);
      if (!w || !h || !field) return;
      surface.w = w; surface.h = h;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!field.shared) field.setSize(w, h);
      field.update();
    };
    const ro = new ResizeObserver(resize);
    const io = new IntersectionObserver(([e]) => { surface.visible = e.isIntersecting; field?.update(); });
    const onVis = () => field?.update();

    // Wait until the browser is idle so the first paint and hydration go first.
    const hasIdle = typeof window.requestIdleCallback === "function";
    const init = () => {
      field = shared ? getShared() : new Field(false);
      field.surfaces.add(surface);
      ro.observe(canvas);
      io.observe(canvas);
      if (!shared) document.addEventListener("visibilitychange", onVis);
      canvas.dataset.ready = "1";
    };
    let handle: number | ReturnType<typeof setTimeout> = 0;
    const schedule = () => { handle = hasIdle ? window.requestIdleCallback(init, { timeout: 4000 }) : globalThis.setTimeout(init, 1500); };
    if (document.readyState === "complete") schedule(); else window.addEventListener("load", schedule, { once: true });

    return () => {
      window.removeEventListener("load", schedule);
      if (hasIdle) window.cancelIdleCallback(handle as number); else globalThis.clearTimeout(handle);
      ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      if (field) { field.surfaces.delete(surface); field.update(); }
    };
  }, [shared]);

  return <canvas ref={ref} className={`neural-field neural-field--${variant} ${className ?? ""}`} aria-hidden="true" />;
}
