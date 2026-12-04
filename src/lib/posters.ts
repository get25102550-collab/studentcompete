/** Poster images that admins upload for competitions and camps (public Supabase Storage bucket). */
export const POSTER_BUCKET = "posters";
export const POSTER_MAX_BYTES = 10 * 1024 * 1024;
export const POSTER_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const posterExt = (type: string) => (type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg");

/** Checks a picked file before uploading; returns a Thai error or null. */
export function checkPosterFile(file: { type: string; size: number }): string | null {
  if (!(POSTER_TYPES as readonly string[]).includes(file.type)) return "รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP";
  if (file.size > POSTER_MAX_BYTES) return `ไฟล์ต้องมีขนาดไม่เกิน ${POSTER_MAX_BYTES / 1024 / 1024} MB`;
  return null;
}

/** Extra images an admin can attach to one competition (besides the poster). */
export const GALLERY_MAX = 12;
