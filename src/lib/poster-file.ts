import "server-only";

export type PosterFile = { type: string; data: Buffer };

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif" };

/**
 * Fetches a poster image from an organiser's site (or our storage), or null when
 * it is slow, too big, not an allowed image type or not reachable. Only public
 * https hosts: no IP literals or local names.
 */
export async function fetchPosterFile(
  url: string | null | undefined,
  { timeoutMs = 3500, maxBytes = 6 * 1024 * 1024, types = /^image\/(png|jpe?g|gif|webp|avif)$/i, accept = "image/*" }: { timeoutMs?: number; maxBytes?: number; types?: RegExp; accept?: string } = {},
): Promise<PosterFile | null> {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || /^(\d+\.){3}\d+$|^\[|^localhost$|\.local$|\.internal$/i.test(u.hostname)) return null;
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(timeoutMs), headers: { accept }, cache: "no-store" });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !types.test(type)) return null;
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > maxBytes) return null;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.byteLength > maxBytes) return null;
    return { type, data };
  } catch {
    return null;
  }
}

/** A safe download name like "poster-<title>.jpg", keeping Thai letters. */
export function posterFileName(title: string, type: string) {
  const base = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "poster";
  return `${base}.${EXT[type] ?? "jpg"}`;
}

/**
 * Responds with the poster as a file download. When the image can't be fetched
 * (hotlink protection, too big, slow), sends the visitor to the original URL so
 * they can still save it from there.
 */
export async function posterDownloadResponse(title: string, posterUrl: string) {
  const file = await fetchPosterFile(posterUrl, { timeoutMs: 8000, maxBytes: 20 * 1024 * 1024 });
  if (!file) return Response.redirect(posterUrl, 302);
  const name = posterFileName(title, file.type);
  // Plain name for old browsers that ignore filename*; modern ones use the Thai name.
  const fallback = /^[\x20-\x7e]+$/.test(name) ? name : `poster.${EXT[file.type] ?? "jpg"}`;
  return new Response(new Uint8Array(file.data), {
    headers: {
      "content-type": file.type,
      "content-length": String(file.data.byteLength),
      "content-disposition": `attachment; filename="${fallback.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "public, max-age=3600, s-maxage=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
