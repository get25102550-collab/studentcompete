"use client";
import { motion, useReducedMotion } from "motion/react";

/** Level history as bars (levels 1–4). Labels carry the values; no colour-only encoding. */
export function GrowthChart({ points }: { points: { date: string; level: number }[] }) {
  const reduce = useReducedMotion();
  const pts = points.slice(-8);
  return (
    <div role="img" aria-label={`ระดับตามเวลา: ${pts.map((p) => `${p.date} ระดับ ${p.level}`).join(", ")}`}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${pts.length},minmax(0,1fr))`, gap: 8, alignItems: "end", height: 110 }}>
        {pts.map((p, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6, justifyContent: "flex-end", height: "100%" }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-heading)", textAlign: "center" }}>L{p.level}</span>
            <motion.span initial={reduce ? false : { scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.5, ease: [0.2, 0, 0, 1] }}
              style={{ height: `${(p.level / 4) * 78}%`, minHeight: 4, transformOrigin: "bottom", background: i === pts.length - 1 ? "var(--color-primary-brand)" : "var(--level-2)", borderRadius: "4px 4px 0 0" }} />
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${pts.length},minmax(0,1fr))`, gap: 8, marginTop: 6 }}>
        {pts.map((p, i) => <span key={i} style={{ fontSize: 11, color: "var(--color-text-muted)", textAlign: "center" }}>{p.date}</span>)}
      </div>
    </div>
  );
}
