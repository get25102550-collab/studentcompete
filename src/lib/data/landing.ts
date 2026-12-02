import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/env";
import { competitionStatus } from "@/lib/domain/matching";
import { categoryLabel } from "@/lib/options";

/** A real, published competition as the landing page shows it. Dates stay ISO so the client can format them per language. */
export type LandingCompetition = {
  id: string;
  title: string;
  organizer: string;
  category: string;
  /** Thai display name of the category. */
  categoryTh: string;
  deadline: string | null;
  status: "open" | "closing-soon";
  posterUrl: string | null;
  levels: ("high_school" | "university")[];
};

export type LandingData = {
  openCompetitions: number;
  openCamps: number;
  organizerCount: number;
  /** Short organizer names for the "listings from" strip, most frequent first. */
  organizers: string[];
  /** Most recent date an admin checked a listing against the organizer's site (ISO). */
  lastChecked: string | null;
  featured: LandingCompetition[];
};

const EMPTY: LandingData = { openCompetitions: 0, openCamps: 0, organizerCount: 0, organizers: [], lastChecked: null, featured: [] };

/** "กองทุน... (กบข. / GPF) ร่วมกับ คณะ..." → "กองทุน..." : keeps the strip short and readable. */
export function shortOrganizer(name: string): string {
  const noParens = name.replace(/\s*\([^)]*\)?/g, " ").replace(/\s+/g, " ").trim();
  const s = (noParens.split(/\s*ร่วมกับ\s*|\s+(?:x|×)\s+|\s*\/\s*|\s+และ\s+/i)[0] ?? noParens).trim();
  return s.length > 36 ? s.slice(0, 34).trimEnd() + "…" : s;
}

/** Real numbers and listings for the public landing page. Anonymous client: RLS returns only published rows. */
export async function getLandingData(): Promise<LandingData> {
  if (!isSupabaseConfigured()) return EMPTY;
  try {
    const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
    const [comps, camps] = await Promise.all([
      supabase.from("competitions").select("id,title,organizer,category,deadline,poster_url,eligibility_levels,source_checked_at")
        .eq("is_published", true).eq("is_sample", false).order("deadline", { ascending: true, nullsFirst: false }).limit(500),
      supabase.from("camps").select("id,organizer,deadline,source_checked_at").eq("is_published", true).limit(500),
    ]);
    const now = new Date();
    const open = (comps.data ?? []).map((c) => ({ c, status: competitionStatus(c.deadline, now) })).filter((x) => x.status !== "closed");
    const openCamps = (camps.data ?? []).filter((c) => competitionStatus(c.deadline, now) !== "closed");

    const freq = new Map<string, number>();
    for (const o of [...open.map((x) => x.c.organizer), ...openCamps.map((c) => c.organizer)]) {
      const k = shortOrganizer(o);
      if (k) freq.set(k, (freq.get(k) ?? 0) + 1);
    }
    const organizers = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);

    const checked = [...open.map((x) => x.c.source_checked_at), ...openCamps.map((c) => c.source_checked_at)].filter(Boolean) as string[];
    const lastChecked = checked.sort().at(-1) ?? null;

    const featured: LandingCompetition[] = open.slice(0, 4).map(({ c, status }) => ({
      id: c.id, title: c.title, organizer: c.organizer, category: c.category, categoryTh: categoryLabel(c.category), deadline: c.deadline,
      status: status as "open" | "closing-soon", posterUrl: c.poster_url, levels: c.eligibility_levels,
    }));

    return { openCompetitions: open.length, openCamps: openCamps.length, organizerCount: freq.size, organizers, lastChecked, featured };
  } catch {
    return EMPTY;
  }
}
