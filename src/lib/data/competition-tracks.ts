import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isMissingColumn } from "@/lib/action";
import { cleanTracks, type TrackItem } from "@/lib/competitions/tracks";

/**
 * A competition's categories/tracks with their dates. Read on its own, not in the
 * shared column list, so every page keeps working before migration
 * 20261207000039 has been run (the query then fails and we show none).
 */
export const getCompetitionTracks = cache(async (id: string): Promise<TrackItem[]> => {
  const db = (await createClient()) as unknown as SupabaseClient;
  const { data, error } = await db.from("competitions").select("tracks").eq("id", id).maybeSingle();
  if (error || !data) return [];
  return cleanTracks((data as { tracks?: unknown }).tracks);
});

/** Saves the tracks on their own update. Returns a note to add to the "saved" message. */
export async function saveCompetitionTracks(supabase: unknown, id: string, items: TrackItem[]): Promise<string> {
  const db = supabase as SupabaseClient;
  const { error } = await db.from("competitions").update({ tracks: items }).eq("id", id);
  if (!error) return "";
  if (isMissingColumn(error, "tracks")) return items.length ? " (ยังบันทึกประเภทการแข่งขันไม่ได้ ต้องรัน migration ประเภทการแข่งขันในฐานข้อมูลก่อน)" : "";
  return " · บันทึกประเภทการแข่งขันไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง";
}
