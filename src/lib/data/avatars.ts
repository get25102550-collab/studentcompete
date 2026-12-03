import "server-only";
import { createClient } from "@/lib/supabase/server";

// Avatars live in a private bucket; storage RLS lets a signed-in user read only profiles they may see.
const TTL = 60 * 60;

/** Signed URLs for avatar paths, keyed by path. Paths the viewer can't read are left out. */
export async function avatarUrls(paths: (string | null | undefined)[]) {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  const out = new Map<string, string>();
  if (!list.length) return out;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("avatars").createSignedUrls(list, TTL);
  for (const row of data ?? []) if (row.path && row.signedUrl && !row.error) out.set(row.path, row.signedUrl);
  return out;
}

export async function avatarUrl(path: string | null | undefined) {
  return path ? (await avatarUrls([path])).get(path) ?? null : null;
}
