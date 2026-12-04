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

const PUBLIC_STORAGE = `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "")}/storage/v1/object/public/`;

/** True for a poster stored in this project's public Supabase Storage (no query string). */
export function isOptimizablePoster(url: string | null | undefined): url is string {
  return !!url && PUBLIC_STORAGE.startsWith("https://") && url.startsWith(PUBLIC_STORAGE) && !url.includes("?");
}
