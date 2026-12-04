/**
 * Poster images in cards and on detail pages are served through Vercel image
 * optimization (/_next/image): a resized WebP instead of the uploaded original,
 * which can be up to 10 MB. Only posters in this project's public Supabase
 * Storage are optimized; posters hosted elsewhere stay as they are.
 *
 * The Hobby plan includes 5,000 image transformations a month. A transformation
 * happens once per image and width while it stays cached (31 days, see
 * next.config.ts), so the widths are kept to a short list. The admin usage page
 * estimates the monthly count from these numbers.
 */
export const POSTER_IMAGE_SIZES = [384] as const;
export const POSTER_DEVICE_SIZES = [640, 828, 1200] as const;
/** Every width a poster can be requested at: the most transformations one image can use. */
export const POSTER_WIDTHS_PER_IMAGE = POSTER_IMAGE_SIZES.length + POSTER_DEVICE_SIZES.length;
/** Vercel Hobby: image transformations included per month. */
export const VERCEL_HOBBY_TRANSFORMS = 5000;
/** How long an optimized poster stays cached (seconds): poster URLs never change, a new upload gets a new path. */
export const POSTER_CACHE_TTL = 31 * 24 * 60 * 60;

/**
 * Supabase projects whose public Storage holds posters: the one the app is configured
 * with, plus the projects that existing poster_url values point at (found on the live
 * /explore page: competition covers and the "posters" bucket). Only these hosts are
 * allowed, so the optimizer cannot be used to resize other people's images on this quota.
 */
const LEGACY_POSTER_HOSTS = ["vntqcayqieokwclmfjut.supabase.co", "avaubciwutoaywkcqcbm.supabase.co"];
function hostOf(url: string | undefined) {
  try { return url ? new URL(url.trim()).hostname : null; } catch { return null; }
}
export const POSTER_STORAGE_HOSTS = [...new Set([hostOf(process.env.NEXT_PUBLIC_SUPABASE_URL), ...LEGACY_POSTER_HOSTS].filter((h): h is string => !!h))];
export const POSTER_STORAGE_PATH = "/storage/v1/object/public/";

/** True for a poster in one of those projects' public Storage (https, no query string). */
export function isOptimizablePoster(url: string | null | undefined): url is string {
  if (!url || url.includes("?")) return false;
  return POSTER_STORAGE_HOSTS.some((h) => url.startsWith(`https://${h}${POSTER_STORAGE_PATH}`));
}
