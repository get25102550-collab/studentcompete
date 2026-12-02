import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { EDU_LABEL, FORMAT_LABEL } from "@/lib/options";
import { thDate } from "@/lib/format";
import { placeLabel } from "./competitions";
import { competitionStatus } from "@/lib/domain/matching";
import type { Tables } from "@/lib/database.types";

export type CampRow = Tables<"camps">;
const COLS = "id,title,organizer,category,description,deadline,starts_on,ends_on,eligibility_levels,min_year,max_year,eligibility_note,fee,seats,location_type,location,official_url,poster_url,is_published,source_checked_at,created_at,updated_at,created_by";

export async function listCamps(opts: { q?: string; category?: string } = {}) {
  const supabase = await createClient();
  let query = supabase.from("camps").select(COLS).eq("is_published", true).order("deadline", { ascending: true, nullsFirst: false }).limit(200);
  if (opts.category) query = query.eq("category", opts.category);
  if (opts.q) {
    const safe = opts.q.replace(/[%,()*]/g, " ").trim().slice(0, 80);
    if (safe) query = query.or(`title.ilike.%${safe}%,organizer.ilike.%${safe}%,category.ilike.%${safe}%,description.ilike.%${safe}%,location.ilike.%${safe}%`);
  }
  const { data, error } = await query;
  return { data: (data ?? []) as CampRow[], error };
}

/** Cached per request, so a page and its generateMetadata share one query. */
export const getCamp = cache(async (id: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("camps").select(COLS).eq("id", id).maybeSingle();
  return data as CampRow | null;
});

/** Same open / closing-soon / closed rule as competitions (by the application deadline). */
export const campStatus = (c: Pick<CampRow, "deadline">) => competitionStatus(c.deadline);

export function feeLabel(fee: number | null) {
  if (fee == null) return undefined;
  return fee === 0 ? "ไม่มีค่าใช้จ่าย" : `ค่าใช้จ่าย ${fee.toLocaleString("th-TH")} บาท`;
}

export function campDates(c: Pick<CampRow, "starts_on" | "ends_on">) {
  if (!c.starts_on) return undefined;
  if (!c.ends_on || c.ends_on === c.starts_on) return `จัดค่าย ${thDate(c.starts_on)}`;
  return `จัดค่าย ${thDate(c.starts_on)} – ${thDate(c.ends_on)}`;
}

export function describeCamp(c: CampRow) {
  const elig = c.eligibility_levels.map((e) => EDU_LABEL[e]).join(", ");
  const loc = placeLabel(FORMAT_LABEL[c.location_type], c.location);
  return {
    eligibility: elig, location: loc, deadline: c.deadline ? thDate(c.deadline) : undefined,
    dates: campDates(c), fee: feeLabel(c.fee), seats: c.seats ? `รับ ${c.seats.toLocaleString("th-TH")} คน` : undefined,
  };
}
