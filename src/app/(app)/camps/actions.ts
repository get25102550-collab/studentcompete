"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOnboardedUser } from "@/lib/auth";
import { str } from "@/lib/validation";

export async function toggleCampBookmark(fd: FormData) {
  const { user } = await requireOnboardedUser();
  const id = str(fd, "camp_id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const supabase = await createClient();
  if (str(fd, "saved") === "1") await supabase.from("camp_bookmarks").delete().eq("user_id", user.id).eq("camp_id", id);
  else await supabase.from("camp_bookmarks").insert({ user_id: user.id, camp_id: id });
  revalidatePath(`/camps/${id}`);
  revalidatePath("/camps");
}
