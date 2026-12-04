import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const PORTFOLIO_TABS = [
  { href: "/portfolio", id: "overview", label: "ภาพรวม" },
  { href: "/portfolio/projects", id: "projects", label: "โครงงาน" },
  { href: "/portfolio/history", id: "history", label: "แข่งขัน" },
  { href: "/portfolio/achievements", id: "achievements", label: "สอบแข่งขัน" },
  { href: "/portfolio/certificates", id: "certificates", label: "ใบประกาศ" },
  { href: "/portfolio/evidence", id: "evidence", label: "หลักฐานพิสูจน์ทักษะ" },
  { href: "/portfolio/import", id: "import", label: "อัปโหลดไฟล์พอร์ตโฟลิโอ" },
];

/** Signed URLs for the signed-in owner's own files (storage RLS checks ownership). */
export async function signOwn(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p);
  if (!list.length) return new Map<string, string>();
  const supabase = await createClient();
  const { data } = await supabase.storage.from("portfolio").createSignedUrls(list, 900);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl!] as [string, string]));
}

/**
 * Signed URLs for files on a public portfolio. Only call with paths read through RLS
 * as public items of a public portfolio; the admin client is needed because anonymous
 * visitors have no storage access.
 */
/** Signed URL for the profile photo on a public portfolio (the avatars bucket is private, so the admin client signs it). */
export async function signPublicAvatar(path: string | null | undefined) {
  if (!path) return null;
  const { data } = await createAdminClient().storage.from("avatars").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export async function signPublic(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p);
  if (!list.length) return new Map<string, string>();
  const admin = createAdminClient();
  const { data } = await admin.storage.from("portfolio").createSignedUrls(list, 600);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl!] as [string, string]));
}
