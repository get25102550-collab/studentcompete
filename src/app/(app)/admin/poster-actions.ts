"use server";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { POSTER_BUCKET, POSTER_MAX_BYTES, POSTER_TYPES, posterExt } from "@/lib/posters";

export type PosterUpload = { ok: true; path: string; token: string; publicUrl: string } | { ok: false; error: string };

/**
 * Lets an admin upload a poster straight from the browser to Supabase Storage.
 * The file goes directly to storage with a one-time signed URL, so large posters
 * don't hit the server's request size limit. The bucket is public: posters are
 * shown to visitors who aren't signed in.
 */
export async function createPosterUpload(type: string, size: number): Promise<PosterUpload> {
  await requireAdmin();
  if (!(POSTER_TYPES as readonly string[]).includes(type)) return { ok: false, error: "รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP" };
  if (!(size > 0) || size > POSTER_MAX_BYTES) return { ok: false, error: `ไฟล์ต้องมีขนาดไม่เกิน ${POSTER_MAX_BYTES / 1024 / 1024} MB` };
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { ok: false, error: "ยังอัปโหลดไม่ได้ เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าที่เก็บไฟล์" };
  }
  const { error: bucketErr } = await admin.storage.getBucket(POSTER_BUCKET);
  if (bucketErr) {
    const { error } = await admin.storage.createBucket(POSTER_BUCKET, { public: true, fileSizeLimit: POSTER_MAX_BYTES, allowedMimeTypes: [...POSTER_TYPES] });
    if (error && !/exist/i.test(error.message)) return { ok: false, error: "สร้างที่เก็บโปสเตอร์ไม่สำเร็จ กรุณาลองใหม่" };
  }
  const now = new Date();
  const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${posterExt(type)}`;
  const { data, error } = await admin.storage.from(POSTER_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "เตรียมอัปโหลดไม่สำเร็จ กรุณาลองใหม่" };
  const publicUrl = admin.storage.from(POSTER_BUCKET).getPublicUrl(path).data.publicUrl;
  return { ok: true, path, token: data.token, publicUrl };
}
