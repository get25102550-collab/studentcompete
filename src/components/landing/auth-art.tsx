"use client";
import { motion, useReducedMotion } from "motion/react";

/** Decorative skill-bar illustration for the auth screens (no data). */
export function AuthSideArt() {
  const reduce = useReducedMotion();
  const rows = [3, 2, 4, 1];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 360 }}>
      <h2 style={{ margin: 0, fontSize: 32, lineHeight: 1.25, fontWeight: 700, color: "#fff", fontFamily: "var(--font-thai)" }}>ศักยภาพของคุณมีค่ามากกว่าคะแนน</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
        {rows.map((lvl, r) => (
          <div key={r} style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 4 }}>
            {[1, 2, 3, 4].map((i) => (
              <motion.span key={i}
                initial={reduce ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ delay: 0.15 + r * 0.12 + i * 0.06, duration: 0.2, ease: [0.42, 0, 1, 1] }}
                style={{ height: 8, borderRadius: 2, transformOrigin: "left", background: i <= lvl ? "var(--sc-green-400)" : "rgba(255,255,255,.12)" }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
