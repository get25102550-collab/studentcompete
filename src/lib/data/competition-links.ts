import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isMissingColumn } from "@/lib/action";
import { cleanExtraLinks, type ExtraLink } from "@/lib/competitions/extra-links";

/**
 * A competition's extra links (Google Form, Facebook, LINE…), in the admin's order.
 * Read on its own, not in the shared column list, so every page keeps working
 * before migration 20261204000027 has been run (the query then fails and we show none).
 */
export const getCompetitionLinks = cache(async (id: string): Promise<ExtraLink[]> => {
  const db = (await createClient()) as unknown as SupabaseClient;
  const { data, error } = await db.from("competitions").select("extra_links").eq("id", id).maybeSingle();
  if (error || !data) return [];
  return cleanExtraLinks((data as { extra_links?: unknown }).extra_links);
});

/**
 * Saves the links on its own update, so the rest of the competition is saved even
 * before the migration exists. Returns a note to add to the "saved" message.
 */
export async function saveCompetitionLinks(supabase: unknown, id: string, links: ExtraLink[]): Promise<string> {
  const db = supabase as SupabaseClient;
  const { error } = await db.from("competitions").update({ extra_links: links }).eq("id", id);
  if (!error) return "";
  if (isMissingColumn(error, "extra_links")) return links.length ? " (ยังบันทึกลิงก์เพิ่มเติมไม่ได้ ต้องรัน migration ลิงก์เพิ่มเติมในฐานข้อมูลก่อน)" : "";
  return " · บันทึกลิงก์เพิ่มเติมไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง";
}
