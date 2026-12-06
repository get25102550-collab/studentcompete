import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isMissingColumn } from "@/lib/action";
import { cleanSchedule, type ScheduleItem } from "@/lib/competitions/schedule";

/**
 * A competition's schedule with admin-written headings. Read on its own so pages keep
 * working before migration 20261207000040 has been run (then: none, and pages show
 * the deadline / start date lines as before).
 */
export const getCompetitionSchedule = cache(async (id: string): Promise<ScheduleItem[]> => {
  const db = (await createClient()) as unknown as SupabaseClient;
  const { data, error } = await db.from("competitions").select("schedule").eq("id", id).maybeSingle();
  if (error || !data) return [];
  return cleanSchedule((data as { schedule?: unknown }).schedule);
});

export async function saveCompetitionSchedule(supabase: unknown, id: string, items: ScheduleItem[]): Promise<string> {
  const db = supabase as SupabaseClient;
  const { error } = await db.from("competitions").update({ schedule: items }).eq("id", id);
  if (!error) return "";
  // Before the migration the deadline / start date are still saved from the schedule, so only extra rows are lost.
  if (isMissingColumn(error, "schedule")) return items.length > 2 ? " (ยังบันทึกกำหนดการอื่นนอกจากวันปิดรับสมัครและวันเริ่มแข่งไม่ได้ ต้องรัน migration กำหนดการก่อน)" : "";
  return " · บันทึกกำหนดการไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง";
}
