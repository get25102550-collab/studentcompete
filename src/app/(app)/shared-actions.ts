"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";

export async function markAllNotificationsRead() {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/", "layout");
}

/** The onboarding tour was finished or skipped: remember it on the account so it doesn't start again on other devices. */
export async function markTourSeen() {
  await requireUser();
  const supabase = await createClient();
  await supabase.auth.updateUser({ data: { onboarding_tour_seen_at: new Date().toISOString() } });
}
