/**
 * Decorative skill-bar illustration for the auth screens (no data).
 *
 * The bars grow in with a CSS animation (`.auth-art__bar` in globals.css), so the
 * login and sign-up pages no longer download the motion library for this alone.
 * Timing matches the old motion version: 0.2s, ease-in, staggered by row and bar,
 * and no animation under prefers-reduced-motion.
 */
export function AuthSideArt() {
  const rows = [3, 2, 4, 1];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 360 }}>
      <h2 style={{ margin: 0, fontSize: 32, lineHeight: 1.25, fontWeight: 700, color: "#fff", fontFamily: "var(--font-thai)" }}>ศักยภาพของคุณมีค่ามากกว่าคะแนน</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
        {rows.map((lvl, r) => (
          <div key={r} style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 4 }}>
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className="auth-art__bar"
                style={{ height: 8, borderRadius: 2, transformOrigin: "left", background: i <= lvl ? "var(--sc-green-400)" : "rgba(255,255,255,.12)", animationDelay: `${150 + r * 120 + i * 60}ms` }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
