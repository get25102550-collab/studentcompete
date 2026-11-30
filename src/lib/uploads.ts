import "server-only";
import { randomUUID } from "node:crypto";

export const UPLOAD_RULES = {
  avatars: { max: 2 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp"] },
  portfolio: { max: 10 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp", "application/pdf"] },
  workspace: {
    max: 10 * 1024 * 1024,
    types: [
      "image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain", "text/csv", "application/zip",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
  },
} as const;
export type Bucket = keyof typeof UPLOAD_RULES;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf", "text/plain": "txt",
  "text/csv": "csv", "application/zip": "zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

/** Magic-byte sniffing so a renamed file can't pass as an image or PDF. */
export async function sniff(file: Blob): Promise<string | null> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (...sig: number[]) => sig.every((v, i) => b[i] === v);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  if (starts(0x25, 0x50, 0x44, 0x46)) return "application/pdf";
  if (starts(0x50, 0x4b, 0x03, 0x04)) return "zip"; // zip/docx/pptx/xlsx
  return null;
}

export type ValidFile = { ok: true; path: string; contentType: string } | { ok: false; error: string };

export async function validateUpload(file: File | null, bucket: Bucket, folder: string): Promise<ValidFile | null> {
  if (!file || file.size === 0) return null;
  const rule = UPLOAD_RULES[bucket];
  if (file.size > rule.max) return { ok: false, error: `ไฟล์ต้องมีขนาดไม่เกิน ${Math.round(rule.max / 1024 / 1024)} MB` };
  const declared = file.type;
  if (!(rule.types as readonly string[]).includes(declared)) return { ok: false, error: "ชนิดไฟล์นี้ไม่รองรับ" };
  const real = await sniff(file);
  const isText = declared === "text/plain" || declared === "text/csv";
  const zipLike = declared === "application/zip" || declared.startsWith("application/vnd.openxmlformats");
  const consistent = isText ? real == null : zipLike ? real === "zip" : real === declared;
  if (!consistent) return { ok: false, error: "เนื้อหาไฟล์ไม่ตรงกับชนิดไฟล์" };
  return { ok: true, path: `${folder}/${randomUUID()}.${EXT[declared]}`, contentType: declared };
}
