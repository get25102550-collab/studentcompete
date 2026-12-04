import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { PUBLIC_BASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/env";

// Rebuild the list at most once an hour so new competitions show up without a redeploy.
export const revalidate = 3600;

/** Public pages only. Sign-in, account and admin pages are left out on purpose. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  // Bump when the terms or privacy policy change, so search engines re-read them.
  const legalUpdated = new Date("2026-12-02");
  const pages: MetadataRoute.Sitemap = [
    { url: PUBLIC_BASE_URL, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${PUBLIC_BASE_URL}/explore`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${PUBLIC_BASE_URL}/explore/camps`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${PUBLIC_BASE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${PUBLIC_BASE_URL}/legal/terms`, lastModified: legalUpdated, changeFrequency: "yearly", priority: 0.2 },
    { url: `${PUBLIC_BASE_URL}/legal/privacy`, lastModified: legalUpdated, changeFrequency: "yearly", priority: 0.2 },
  ];

  if (!isSupabaseConfigured()) return pages;
  try {
    // Anonymous client without cookies: row-level security returns only published rows.
    const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
    const { data } = await supabase
      .from("competitions")
      .select("id,updated_at,category")
      .eq("is_published", true)
      .eq("is_sample", false)
      .limit(5000);
    // One list page per category ("รวมงานแข่ง Data & AI" and so on).
    for (const cat of new Set((data ?? []).map((c) => c.category).filter(Boolean))) {
      pages.push({ url: `${PUBLIC_BASE_URL}/explore?category=${encodeURIComponent(cat)}`, lastModified: now, changeFrequency: "daily", priority: 0.8 });
    }
    for (const c of data ?? []) {
      pages.push({ url: `${PUBLIC_BASE_URL}/explore/${c.id}`, lastModified: c.updated_at ?? undefined, changeFrequency: "weekly", priority: 0.7 });
    }
    // Academic camps: one list page per category, then each camp.
    const { data: camps } = await supabase.from("camps").select("id,updated_at,category").eq("is_published", true).limit(5000);
    for (const cat of new Set((camps ?? []).map((c) => c.category).filter(Boolean))) {
      pages.push({ url: `${PUBLIC_BASE_URL}/explore/camps?category=${encodeURIComponent(cat)}`, lastModified: now, changeFrequency: "daily", priority: 0.8 });
    }
    for (const c of camps ?? []) {
      pages.push({ url: `${PUBLIC_BASE_URL}/explore/camps/${c.id}`, lastModified: c.updated_at ?? undefined, changeFrequency: "weekly", priority: 0.7 });
    }
  } catch {
    // A database hiccup should not break the sitemap: serve the static pages.
  }
  return pages;
}
