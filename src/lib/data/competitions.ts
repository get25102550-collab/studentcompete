import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "./skills";
import type { MatchCompetition, MatchProfile } from "@/lib/domain/matching";
import type { Profile } from "@/lib/auth";
import { EDU_LABEL, COMP_FORMAT_LABEL, FORMAT_LABEL } from "@/lib/options";
import { thDate } from "@/lib/format";
import type { Tables } from "@/lib/database.types";

export type CompetitionRow = Tables<"competitions"> & { competition_requirements: { skill_id: number; required_level: number }[] };
const COLS = "id,title,organizer,category,description,deadline,starts_on,eligibility_levels,min_year,max_year,eligibility_note,format,team_size_min,team_size_max,location_type,location,official_url,poster_url,is_published,is_sample,source_checked_at,created_at,updated_at,created_by,competition_requirements(skill_id,required_level)";

export async function listCompetitions(opts: { q?: string; category?: string; ids?: string[] } = {}) {
  const supabase = await createClient();
  let query = supabase.from("competitions").select(COLS).eq("is_published", true).order("deadline", { ascending: true, nullsFirst: false }).limit(200);
  if (opts.category) query = query.eq("category", opts.category);
  if (opts.ids) query = query.in("id", opts.ids.length ? opts.ids : ["00000000-0000-0000-0000-000000000000"]);
  if (opts.q) {
    const safe = opts.q.replace(/[%,()*]/g, " ").trim().slice(0, 80);
    if (safe) query = query.or(`title.ilike.%${safe}%,organizer.ilike.%${safe}%,category.ilike.%${safe}%,description.ilike.%${safe}%`);
  }
  const { data, error } = await query;
  return { data: (data ?? []) as unknown as CompetitionRow[], error };
}

/** Cached per request, so a page and its generateMetadata share one query. */
export const getCompetition = cache(async (id: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("competitions").select(COLS).eq("id", id).maybeSingle();
  return data as unknown as CompetitionRow | null;
});

/**
 * Extra images for a competition, in the admin's order. Read on its own (not in COLS)
 * so lists and pages keep working before the gallery migration has been run.
 */
export const getCompetitionGallery = cache(async (id: string): Promise<string[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("competitions").select("gallery_urls").eq("id", id).maybeSingle();
  if (error || !data) return [];
  return (data.gallery_urls ?? []).filter((u: string) => /^https:\/\//i.test(u));
});

export async function toMatchInput(rows: CompetitionRow[]): Promise<MatchCompetition[]> {
  const { byId } = await getCatalog();
  return rows.map((c) => ({
    id: c.id, title: c.title, category: c.category, deadline: c.deadline, eligibility_levels: c.eligibility_levels,
    min_year: c.min_year, max_year: c.max_year, format: c.format,
    requirements: (c.competition_requirements ?? []).map((r) => ({ ...r, skill_name: byId.get(r.skill_id)?.name_th ?? "ทักษะ" })),
  }));
}

export function profileForMatch(p: Profile): MatchProfile {
  return {
    education_level: p.education_level, academic_year: p.academic_year, competition_categories: p.competition_categories,
    interests: p.interests, team_preference: p.team_preference,
  };
}

/** "4 คน" when the size is fixed, "2–5 คน" for a range. */
export function teamSize(min: number | null, max: number) {
  const lo = min ?? 1;
  return lo >= max ? `${max} คน` : `${lo}–${max} คน`;
}

/** "ออนไซต์ · อาคาร FYI" but never "ออนไซต์ · ออนไซต์ (Onsite)": skips a location that only repeats the format. */
export function placeLabel(format: string, location: string | null | undefined) {
  const loc = location?.trim();
  if (!loc) return format;
  if (loc.startsWith(format) || /^(online|onsite|on-site|hybrid)\b/i.test(loc)) {
    const rest = loc.replace(new RegExp(`^${format}`), "").replace(/^\s*\((online|onsite|on-site|hybrid)\)\s*/i, "").replace(/^(online|onsite|on-site|hybrid)\b\s*/i, "").replace(/^[\s·:,-]+/, "").trim();
    return rest ? `${format} · ${rest}` : format;
  }
  return `${format} · ${loc}`;
}

export function describeCompetition(c: CompetitionRow) {
  const fmt = COMP_FORMAT_LABEL[c.format] + (c.format !== "individual" && c.team_size_max ? ` · ${teamSize(c.team_size_min, c.team_size_max)}` : "");
  const elig = c.eligibility_levels.map((e) => EDU_LABEL[e]).join(", ");
  const loc = placeLabel(FORMAT_LABEL[c.location_type], c.location);
  return { format: fmt, eligibility: elig, location: loc, deadline: c.deadline ? thDate(c.deadline) : undefined };
}
