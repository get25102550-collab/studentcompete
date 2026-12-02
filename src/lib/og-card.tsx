import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SC_MARK_SVG } from "@/components/ui/sc-mark";

/**
 * Link-preview cards (Facebook, LINE, X…) for competition and camp pages.
 *
 * Posters come from organisers' own sites. Pointing og:image straight at them
 * made previews unreliable: Facebook often gave up on large, slow or
 * hotlink-protected images, and without known dimensions it shows no image on
 * the first share. So every detail page now points og:image at a 1200x630 PNG
 * served from our own domain, with the poster drawn in when it can be fetched.
 */
export const OG_SIZE = { width: 1200, height: 630 };

const FONT_DIR = join(process.cwd(), "src/assets/fonts");
let fontsPromise: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]> | null = null;
function loadFonts() {
  // Thai and Latin glyphs live in separate subset files; giving each subset its own
  // family name keeps the bold weight for both scripts (one shared name lost it).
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

const POSTER_TYPES = /^image\/(png|jpe?g|gif)$/i;
const MAX_POSTER_BYTES = 6 * 1024 * 1024;

/** Fetches an organiser's poster as a data URL, or null when it is slow, too big, not an image or not reachable. */
export async function fetchPoster(url: string | null | undefined, timeoutMs = 3500): Promise<string | null> {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  // Only public https hosts: no IP literals or local names.
  if (u.protocol !== "https:" || /^(\d+\.){3}\d+$|^\[|^localhost$|\.local$|\.internal$/i.test(u.hostname)) return null;
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: "image/png,image/jpeg,image/gif;q=0.9" }, cache: "no-store" });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!res.ok || !POSTER_TYPES.test(type)) return null;
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_POSTER_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > MAX_POSTER_BYTES) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

function clip(s: string | null | undefined, max: number) {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trim()}…` : t;
}

export type ShareCard = {
  kicker: string; // e.g. "การแข่งขัน · Robotics"
  title: string;
  organizer?: string | null;
  facts: (string | null | undefined)[];
  poster?: string | null; // data URL from fetchPoster
};

const SC_MARK_URL = `data:image/svg+xml;utf8,${encodeURIComponent(SC_MARK_SVG)}`;

const C = { bg: "#1A3A33", bgDeep: "#0F212E", text: "#FFFFFF", muted: "#B9C9D3", accent: "#B5FFBC" };

export async function renderShareCard(card: ShareCard, headers: Record<string, string> = {}) {
  const fonts = await loadFonts();
  const title = clip(card.title, card.poster ? 80 : 110);
  // The poster takes ~36% of the width, so titles shrink sooner when one is shown.
  const len = card.poster ? title.length * 1.8 : title.length;
  const titleSize = len > 90 ? 44 : len > 60 ? 50 : len > 36 ? 58 : 66;
  const facts = card.facts.filter((f): f is string => !!f).map((f) => clip(f, 60)).slice(0, 3);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: C.bg, fontFamily: "Plex latin, Plex thai", color: C.text }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "56px 56px 48px 64px", minWidth: 0 }}>
          <div style={{ display: "flex", fontSize: 26, color: C.accent, fontWeight: 700 }}>{clip(card.kicker, 48)}</div>
          <div style={{ display: "flex", fontSize: titleSize, fontWeight: 700, lineHeight: 1.25, marginTop: 20 }}>{title}</div>
          {card.organizer ? <div style={{ display: "flex", fontSize: 28, color: C.muted, marginTop: 24 }}>{`จัดโดย ${clip(card.organizer, 52)}`}</div> : null}
          <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
            {facts.map((f) => (
              <div key={f} style={{ display: "flex", fontSize: 26, color: C.text, marginTop: 8 }}>{`• ${f}`}</div>
            ))}
            <div style={{ display: "flex", alignItems: "center", marginTop: 26, fontSize: 28, fontWeight: 700 }}>
              {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
              <img src={SC_MARK_URL} width={44} height={44} style={{ width: 44, height: 44, marginRight: 14 }} />
              studentcompete.online
            </div>
          </div>
        </div>
        {card.poster ? (
          <div style={{ display: "flex", width: 430, height: "100%", background: "#0A1E29", alignItems: "center", justifyContent: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={card.poster} width={430} height={630} style={{ width: 430, height: 630, objectFit: "contain" }} />
          </div>
        ) : null}
      </div>
    ),
    {
      ...OG_SIZE,
      fonts,
      headers: {
        // Cache at the CDN: crawlers get a fast answer, and the ?v= in the URL changes when the row is edited.
        "Cache-Control": "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400",
        ...headers,
      },
    },
  );
}

/** Cache-busting version for og:image URLs: changes whenever the row is edited. */
export function ogVersion(updatedAt: string | null | undefined) {
  const t = updatedAt ? Date.parse(updatedAt) : NaN;
  return Number.isFinite(t) ? Math.floor(t / 1000).toString(36) : "1";
}
