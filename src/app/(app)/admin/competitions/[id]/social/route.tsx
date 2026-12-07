import { getSessionUser, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";
import { fetchPoster } from "@/lib/og-card";
import { renderSocialPost, SOCIAL_SIZES, type SocialSize } from "@/lib/social-post";
import { buildSocialPost, cleanHighlights, type SocialPostInput } from "@/lib/competitions/social-post";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Instagram/Facebook post image for one competition (admins only).
 * ?size=4x5|1x1 &ribbon=auto|none|<text> &h=<highlight> (repeatable) &t=<title> &download=1
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSessionUser()) || !(await isAdmin())) return new Response("Forbidden", { status: 403 });
  const { id } = await params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  const sp = new URL(req.url).searchParams;
  const size = (sp.get("size") ?? "4x5") as SocialSize;
  if (!(size in SOCIAL_SIZES)) return new Response("Bad size", { status: 400 });

  const supabase = await createClient();
  const { data: c } = await supabase.from("competitions").select("*").eq("id", id).maybeSingle();
  if (!c) return new Response("Not found", { status: 404 });

  const post = buildSocialPost(c as unknown as SocialPostInput, SITE_URL, {
    ribbon: sp.get("ribbon"),
    highlights: cleanHighlights(sp.getAll("h").flatMap((h) => h.split(/\r?\n/))),
    title: sp.get("t"),
  });
  const poster = await fetchPoster(c.poster_url, 6000);
  const { width, height } = SOCIAL_SIZES[size];
  const headers: Record<string, string> = {};
  if (sp.get("download")) headers["Content-Disposition"] = `attachment; filename="studentcompete-${id.slice(0, 8)}-${size}-${width}x${height}.png"`;
  return renderSocialPost({ ...post, poster }, size, headers);
}
