import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isMissingColumn } from "@/lib/action";
import { cleanFeeItems, type FeeItem } from "@/lib/competitions/fees";

/**
 * A competition's application fees, in the admin's order. Read on its own, not in
 * the shared column list, so every page keeps working before migration
 * 20261205000034 has been run (the query then fails and we show none).
 */
export const getCompetitionFees = cache(async (id: string): Promise<FeeItem[]> => {
  const db = (await createClient()) as unknown as SupabaseClient;
  const { data, error } = await db.from("competitions").select("fee_items").eq("id", id).maybeSingle();
  if (error || !data) return [];
  return cleanFeeItems((data as { fee_items?: unknown }).fee_items);
});

/**
 * Saves the fees on their own update, so the rest of the competition is saved even
 * before the migration exists. Returns a note to add to the "saved" message.
 */
export async function saveCompetitionFees(supabase: unknown, id: string, items: FeeItem[]): Promise<string> {
  const db = supabase as SupabaseClient;
  const { error } = await db.from("competitions").update({ fee_items: items }).eq("id", id);
  if (!error) return "";
  if (isMissingColumn(error, "fee_items")) return items.length ? " (ยังบันทึกค่าใช้จ่ายในการสมัครไม่ได้ ต้องรัน migration ค่าใช้จ่ายในฐานข้อมูลก่อน)" : "";
  return " · บันทึกค่าใช้จ่ายในการสมัครไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง";
}
