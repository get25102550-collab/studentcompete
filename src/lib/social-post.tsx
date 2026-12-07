import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { SC_MARK_SVG } from "@/components/ui/sc-mark";
import { scheduleRows, type ScheduleRow } from "@/lib/competitions/social-post";
import type { ScheduleItem } from "@/lib/competitions/schedule";

/**
 * Social media post images (Instagram / Facebook feed) for a competition:
 * 1080x1350 (4:5) and 1080x1080 (1:1). Admins download them from
 * /admin/competitions/[id]. Layout: navy brand header, the poster as the hero,
 * a yellow ribbon, key facts + highlights, and a pine-green strip with the
 * title and a QR code to the public page. The same design as the generator in
 * project files studentcompete/social-post-template/.
 */
export const SOCIAL_SIZES = {
  "4x5": { width: 1080, height: 1350 },
  "1x1": { width: 1080, height: 1080 },
} as const;
export type SocialSize = keyof typeof SOCIAL_SIZES;

export type SocialPost = {
  title: string;
  kicker: string; // small line above the title, e.g. category
  organizer?: string | null;
  ribbon?: string | null;
  schedule: ScheduleItem[]; // the admin's กำหนดการ, their own headings
  facts: { icon: "users" | "wallet"; label: string; value: string }[];
  highlights: string[];
  highlightsTitle?: string;
  url: string; // QR target
  poster?: string | null; // data URL from fetchPoster
};

const C = { night: "#0F212E", ink: "#0F171D", deep: "#0B1821", pine: "#3A7D46", pine2: "#2E6639", mint: "#B5FFBC", yellow: "#FFEE00" };

const FONT_DIR = join(process.cwd(), "src/assets/fonts");
let fontsPromise: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]> | null = null;
function loadFonts() {
  fontsPromise ??= Promise.all(
    (["latin", "thai"] as const).flatMap((subset) =>
      ([400, 700] as const).map(async (weight) => ({
        name: `Plex ${subset}`, weight, style: "normal" as const,
        data: await readFile(join(FONT_DIR, `ibm-plex-sans-thai-${subset}-${weight}-normal.woff`)),
      })),
    ),
  ).catch((e) => {
    fontsPromise = null;
    throw e;
  });
  return fontsPromise;
}

// lucide-style icons as SVG data URLs (Satori draws <img> reliably)
const ICON_PATHS = {
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/>',
} as const;
function iconUrl(name: keyof typeof ICON_PATHS, color: string, sw = 2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
function Icon({ name, size, color, sw }: { name: keyof typeof ICON_PATHS; size: number; color: string; sw?: number }) {
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img src={iconUrl(name, color, sw)} width={size} height={size} style={{ width: size, height: size, flexShrink: 0 }} />;
}

/** Faint neural-network texture, the brand's background motif. Deterministic per seed. */
function neuralUrl(w: number, h: number, seed: number, n: number, maxD: number, op: number) {
  let s = seed >>> 0;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pts = Array.from({ length: n }, () => ({ x: r() * w, y: r() * h, r: 1.4 + r() * 2 }));
  let out = "";
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
    if (d < maxD) out += `<line x1="${pts[i].x.toFixed(1)}" y1="${pts[i].y.toFixed(1)}" x2="${pts[j].x.toFixed(1)}" y2="${pts[j].y.toFixed(1)}" stroke="${C.mint}" stroke-opacity="${(op * (1 - d / maxD)).toFixed(3)}"/>`;
  }
  out += pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" fill="${C.mint}" fill-opacity="${(op * 2).toFixed(2)}"/>`).join("");
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${out}</svg>`)}`;
}

const thaiWords = new Intl.Segmenter("th", { granularity: "word" });
/** Satori only wraps at spaces, and Thai has none: put a zero-width space between Thai words so lines can break. */
function wrapThai(t: string) {
  if (!/[\u0E00-\u0E7F]/.test(t)) return t;
  return Array.from(thaiWords.segment(t), (x) => x.segment).join("\u200B").replace(/\u200B(\s)/g, "$1").replace(/(\s)\u200B/g, "$1");
}
function clip(s: string | null | undefined, max: number) {
  const raw = (s ?? "").replace(/\s+/g, " ").trim();
  return wrapThai(raw.length > max ? `${raw.slice(0, max - 1).trim()}…` : raw);
}

/** Title size from its length: Satori can't measure, so shrink by character count (Thai marks don't take width). */
function titleSize(title: string, base: number) {
  const len = title.replace(/[ัิ-ฺ็-๎]/g, "").length;
  return len > 70 ? base - 18 : len > 52 ? base - 12 : len > 36 ? base - 6 : base;
}

const MARK_URL = `data:image/svg+xml;utf8,${encodeURIComponent(SC_MARK_SVG)}`;
const SITE_HOST = "studentcompete.online";

function Header({ h }: { h: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: h, padding: "0 40px", background: "rgba(11,24,33,0.94)", borderBottom: `2px solid ${C.pine}` }}>
      <div style={{ display: "flex", alignItems: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={MARK_URL} width={h - 32} height={h - 32} style={{ width: h - 32, height: h - 32, borderRadius: 12, border: "1px solid rgba(181,255,188,0.35)" }} />
        <div style={{ display: "flex", marginLeft: 14, fontSize: 31, fontWeight: 700, letterSpacing: -0.5 }}>
          <span style={{ color: "#fff" }}>Student</span>
          <span style={{ color: C.mint }}>Compete</span>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", fontSize: 22, fontWeight: 700, color: "rgba(255,255,255,0.88)" }}>
        <Icon name="globe" size={22} color={C.mint} />
        <span style={{ marginLeft: 8 }}>{SITE_HOST}</span>
      </div>
    </div>
  );
}

function Ribbon({ text, size, style }: { text: string; size: number; style: Record<string, string | number> }) {
  return (
    <div style={{ display: "flex", alignItems: "center", background: C.yellow, color: C.ink, fontWeight: 700, fontSize: size, padding: "10px 24px 12px 20px", ...style }}>
      <Icon name="trophy" size={size - 4} color={C.ink} sw={2.4} />
      <span style={{ marginLeft: 10 }}>{text}</span>
    </div>
  );
}

function Facts({ facts, gap }: { facts: SocialPost["facts"]; gap: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {facts.map((f, i) => (
        <div key={f.label} style={{ display: "flex", alignItems: "center", marginTop: i ? gap : 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 48, height: 48, borderRadius: 12, background: "rgba(181,255,188,0.14)", flexShrink: 0 }}>
            <Icon name={f.icon} size={24} color={C.mint} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 14, minWidth: 0, flex: 1 }}>
            <div style={{ display: "flex", fontSize: 18, lineHeight: 1.2, color: "rgba(255,255,255,0.6)" }}>{f.label}</div>
            <div style={{ display: "flex", fontSize: 24, lineHeight: 1.25, marginTop: 3, fontWeight: 700, color: "#fff", lineClamp: 2 }}>{clip(f.value, 60)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Highlights({ items, title = "ไฮไลต์" }: { items: string[]; title?: string }) {
  if (!items.length) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", alignSelf: "flex-start", background: C.mint, color: C.ink, fontWeight: 700, fontSize: 19, padding: "5px 14px 7px", borderRadius: 8 }}>
        <Icon name="trophy" size={20} color={C.ink} sw={2.4} />
        <span style={{ marginLeft: 8 }}>{title}</span>
      </div>
      {items.map((h) => (
        <div key={h} style={{ display: "flex", alignItems: "flex-start", marginTop: 12, fontSize: 22, lineHeight: 1.35, color: "rgba(255,255,255,0.92)" }}>
          <div style={{ display: "flex", marginTop: 4 }}><Icon name="check" size={22} color={C.mint} sw={3} /></div>
          <div style={{ display: "flex", marginLeft: 10, flex: 1, lineClamp: 2 }}>{clip(h, 70)}</div>
        </div>
      ))}
    </div>
  );
}

function Schedule({ rows, font }: { rows: ScheduleRow[]; font: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", alignSelf: "flex-start", background: C.yellow, color: C.ink, fontWeight: 700, fontSize: 19, padding: "5px 14px 7px", borderRadius: 8, marginBottom: 6 }}>
        <Icon name="calendar" size={20} color={C.ink} sw={2.4} />
        <span style={{ marginLeft: 8 }}>กำหนดการ</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", marginTop: 8, paddingBottom: 8, borderBottom: i < rows.length - 1 ? "1px solid rgba(181,255,188,0.14)" : "none", opacity: r.past ? 0.5 : 1 }}>
          <div style={{ display: "flex", width: 10, height: 10, borderRadius: 5, background: r.hot ? C.yellow : C.mint, marginRight: 12, flexShrink: 0 }} />
          <div style={{ display: "flex", flex: 1, minWidth: 0, fontSize: font - 2, lineHeight: 1.3, color: "rgba(255,255,255,0.78)", lineClamp: 1, paddingRight: 12 }}>{clip(r.label, 30)}</div>
          <div style={{ display: "flex", flexShrink: 0, fontSize: font, lineHeight: 1.3, fontWeight: 700, color: r.hot ? C.yellow : "#fff" }}>{r.value}</div>
        </div>
      ))}
    </div>
  );
}

function Bottom({ p, qr, h, qrSize, base }: { p: SocialPost; qr: string; h: number; qrSize: number; base: number }) {
  const title = clip(p.title, 110);
  return (
    <div style={{ position: "absolute", left: 0, bottom: 0, width: 1080, height: h, display: "flex", alignItems: "center", padding: "0 40px", background: `linear-gradient(100deg, ${C.pine2} 0%, ${C.pine} 55%, #2F6E3B 100%)` }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={neuralUrl(1080, h, 5, 22, 160, 0.12)} width={1080} height={h} style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 6, background: C.yellow }} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, paddingRight: 28 }}>
        {p.kicker ? <div style={{ display: "flex", alignSelf: "flex-start", fontSize: 22, fontWeight: 700, color: C.mint, paddingBottom: 10, borderBottom: "2px solid rgba(181,255,188,0.4)", marginBottom: 12 }}>{clip(p.kicker, 48)}</div> : null}
        <div style={{ display: "flex", fontSize: titleSize(title, base), fontWeight: 700, lineHeight: 1.3, color: "#fff", lineClamp: 3 }}>{title}</div>
        {p.organizer ? <div style={{ display: "flex", marginTop: 10, fontSize: 24, color: "rgba(255,255,255,0.85)", lineClamp: 1 }}>{`จัดโดย ${clip(p.organizer, 50)}`}</div> : null}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", background: C.yellow, color: C.ink, fontWeight: 700, fontSize: 20, padding: "6px 14px 8px", borderRadius: "10px 10px 0 0" }}>
          <Icon name="scan" size={22} color={C.ink} sw={2.6} />
          <span style={{ marginLeft: 8 }}>สแกนดูรายละเอียด</span>
        </div>
        <div style={{ display: "flex", background: "#fff", padding: 12, borderRadius: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={qr} width={qrSize} height={qrSize} style={{ width: qrSize, height: qrSize }} />
        </div>
        <div style={{ display: "flex", marginTop: 8, fontSize: 16, fontWeight: 700, color: "rgba(255,255,255,0.85)" }}>{SITE_HOST}</div>
      </div>
    </div>
  );
}

const BG = `radial-gradient(circle at 0% 0%, rgba(58,125,70,0.55) 0%, rgba(58,125,70,0) 45%), radial-gradient(circle at 100% 100%, rgba(56,82,100,0.8) 0%, rgba(56,82,100,0) 50%), linear-gradient(180deg, ${C.night}, ${C.ink})`;

function Portrait({ p, qr }: { p: SocialPost; qr: string }) {
  const W = 1080, H = 1350, HEAD = 92, BOT = 300, INFO = 340, heroH = H - HEAD - BOT - INFO;
  const rows = scheduleRows(p.schedule, 5);
  return (
    <div style={{ display: "flex", position: "relative", width: W, height: H, backgroundImage: BG, fontFamily: "Plex latin, Plex thai", color: "#fff" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={neuralUrl(W, H, 11, 46, 170, 0.16)} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: W, display: "flex", flexDirection: "column" }}><Header h={HEAD} /></div>
      <div style={{ position: "absolute", left: 0, top: HEAD, width: W, height: heroH + 60, backgroundImage: "radial-gradient(circle at 50% 45%, rgba(58,125,70,0.45) 0%, rgba(58,125,70,0) 55%)" }} />
      <div style={{ position: "absolute", left: 130, top: HEAD + 26, width: W - 260, height: heroH - 26, display: "flex", justifyContent: "center", alignItems: "flex-start" }}>
        {p.poster ? (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img src={p.poster} style={{ maxWidth: W - 260, maxHeight: heroH - 26, objectFit: "contain" }} />
        ) : (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: W - 260, height: heroH - 26, borderRadius: 16, background: "rgba(181,255,188,0.08)", border: "2px solid rgba(181,255,188,0.25)", fontSize: 44, fontWeight: 700, color: C.mint, textAlign: "center", padding: 40, lineHeight: 1.3 }}>{clip(p.title, 60)}</div>
        )}
      </div>
      {p.ribbon ? <Ribbon text={p.ribbon} size={30} style={{ position: "absolute", left: 0, top: HEAD + 40, borderRadius: "0 14px 14px 0" }} /> : null}
      <div style={{ position: "absolute", left: 40, top: HEAD + heroH + 20, width: W - 80, height: INFO - 36, display: "flex" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 500, paddingRight: 28 }}>
          {rows.length ? <Schedule rows={rows} font={22} /> : <Facts facts={p.facts} gap={12} />}
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, paddingLeft: 28, borderLeft: "2px solid rgba(181,255,188,0.22)" }}>
          {rows.length ? <Facts facts={p.facts} gap={12} /> : null}
          {rows.length && p.highlights.length ? <div style={{ display: "flex", height: 18 }} /> : null}
          <Highlights items={p.highlights.slice(0, rows.length ? 2 : 4)} title={p.highlightsTitle} />
        </div>
      </div>
      <Bottom p={p} qr={qr} h={BOT} qrSize={168} base={60} />
    </div>
  );
}

function Square({ p, qr }: { p: SocialPost; qr: string }) {
  const W = 1080, H = 1080, HEAD = 86, BOT = 262, bodyH = H - HEAD - BOT, PW = 470;
  const rows = scheduleRows(p.schedule, 4);
  return (
    <div style={{ display: "flex", position: "relative", width: W, height: H, backgroundImage: BG, fontFamily: "Plex latin, Plex thai", color: "#fff" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={neuralUrl(W, H, 3, 46, 170, 0.16)} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: W, display: "flex", flexDirection: "column" }}><Header h={HEAD} /></div>
      <div style={{ position: "absolute", left: 0, top: HEAD, width: PW + 60, height: bodyH, backgroundImage: "radial-gradient(circle at 50% 50%, rgba(58,125,70,0.45) 0%, rgba(58,125,70,0) 60%)" }} />
      <div style={{ position: "absolute", left: 30, top: HEAD + 24, width: PW, height: bodyH - 48, display: "flex", justifyContent: "center", alignItems: "center" }}>
        {p.poster ? (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img src={p.poster} style={{ maxWidth: PW, maxHeight: bodyH - 48, objectFit: "contain" }} />
        ) : (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: PW, height: bodyH - 48, borderRadius: 16, background: "rgba(181,255,188,0.08)", border: "2px solid rgba(181,255,188,0.25)", fontSize: 38, fontWeight: 700, color: C.mint, textAlign: "center", padding: 32, lineHeight: 1.3 }}>{clip(p.title, 60)}</div>
        )}
      </div>
      <div style={{ position: "absolute", left: PW + 90, top: HEAD + 20, width: W - PW - 130, height: bodyH - 40, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {p.ribbon ? <Ribbon text={p.ribbon} size={26} style={{ alignSelf: "flex-start", borderRadius: 12, marginBottom: 18 }} /> : null}
        {rows.length ? <Schedule rows={rows} font={21} /> : null}
        {rows.length ? <div style={{ display: "flex", height: 2, background: "rgba(181,255,188,0.22)", margin: "16px 0" }} /> : null}
        <Facts facts={p.facts} gap={10} />
        {p.highlights.length ? <div style={{ display: "flex", height: 2, background: "rgba(181,255,188,0.22)", margin: "16px 0" }} /> : null}
        <Highlights items={p.highlights.slice(0, rows.length ? 2 : 3)} title={p.highlightsTitle} />
      </div>
      <Bottom p={p} qr={qr} h={BOT} qrSize={150} base={52} />
    </div>
  );
}

export async function renderSocialPost(p: SocialPost, size: SocialSize, headers: Record<string, string> = {}) {
  const [fonts, qrSvg] = await Promise.all([loadFonts(), QRCode.toString(p.url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: C.ink, light: "#ffffff" } })]);
  const qr = `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`;
  const facts = p.facts.slice(0, 4);
  const post = { ...p, facts };
  return new ImageResponse(size === "4x5" ? <Portrait p={post} qr={qr} /> : <Square p={post} qr={qr} />, {
    ...SOCIAL_SIZES[size],
    fonts,
    headers: { "Cache-Control": "private, no-store", ...headers },
  });
}
