"use server";
import { isFullNameTaken } from "@/lib/accounts";
import { REAL_NAME_MESSAGE } from "@/lib/real-name";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOnboardedUser } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, isMissingColumn, isNameConflict, isRealNameRejected, isUsernameConflict, NAME_IN_USE, USERNAME_IN_USE, type ActionState } from "@/lib/action";
import { bool, list, profileSchema, str } from "@/lib/validation";
import { validateUpload } from "@/lib/uploads";

export async function updateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = profileSchema.safeParse({
    full_name: str(fd, "full_name"), full_name_en: str(fd, "full_name_en"), username: str(fd, "username"), show_username: bool(fd, "show_username"), education_level: str(fd, "education_level"), institution: str(fd, "institution"), faculty: str(fd, "faculty"),
    academic_year: str(fd, "academic_year"), bio: str(fd, "bio"), learning_goals: str(fd, "learning_goals"), interests: list(fd, "interests"),
    skills_to_develop: list(fd, "skills_to_develop"), career_interests: list(fd, "career_interests"), competition_categories: list(fd, "competition_categories"),
    team_preference: str(fd, "team_preference"), experience_level: str(fd, "experience_level"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  if (await isFullNameTaken(parsed.data.full_name, user.id)) return { fieldErrors: { full_name: NAME_IN_USE } };
  const supabase = await createClient();
  let { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  // Before migration 15 the English name column does not exist; save the rest.
  if (isMissingColumn(error, "full_name_en")) {
    const { full_name_en: _en, ...rest } = parsed.data; void _en;
    ({ error } = await supabase.from("profiles").update(rest).eq("id", user.id));
  }
  // Before migration 24 the username columns do not exist; save the rest and say so.
  let usernameSkipped = false;
  if (isMissingColumn(error, "username")) {
    const { username: _u, show_username: _s, ...rest } = parsed.data; void _u; void _s;
    ({ error } = await supabase.from("profiles").update(rest).eq("id", user.id));
    usernameSkipped = true;
  }
  if (error) {
    if (isNameConflict(error)) return { fieldErrors: { full_name: NAME_IN_USE } };
    if (isRealNameRejected(error)) return { fieldErrors: { full_name: REAL_NAME_MESSAGE } };
    if (isUsernameConflict(error)) return { fieldErrors: { username: USERNAME_IN_USE } };
    return { error: friendlyDbError(error) };
  }
  revalidatePath("/", "layout");
  if (usernameSkipped && parsed.data.username) return { error: "บันทึกโปรไฟล์แล้ว แต่ระบบยังตั้งชื่อผู้ใช้ไม่ได้ในตอนนี้ ลองใหม่ภายหลัง" };
  return { ok: true, message: "บันทึกโปรไฟล์แล้ว" };
}

export async function uploadAvatar(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, profile } = await requireOnboardedUser();
  const file = fd.get("avatar") as File | null;
  const v = await validateUpload(file, "avatars", user.id);
  if (!v) return { fieldErrors: { avatar: "เลือกไฟล์รูปภาพ" } };
  if (!v.ok) return { fieldErrors: { avatar: v.error } };
  const supabase = await createClient();
  const up = await supabase.storage.from("avatars").upload(v.path, file!, { contentType: v.contentType });
  if (up.error) return { error: "อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง" };
  const { error } = await supabase.from("profiles").update({ avatar_path: v.path }).eq("id", user.id);
  if (error) { await supabase.storage.from("avatars").remove([v.path]); return { error: friendlyDbError(error) }; }
  if (profile.avatar_path) await supabase.storage.from("avatars").remove([profile.avatar_path]);
  revalidatePath("/", "layout");
  return { ok: true, message: "เปลี่ยนรูปโปรไฟล์แล้ว" };
}

export async function removeAvatar() {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();
  await supabase.from("profiles").update({ avatar_path: null }).eq("id", user.id);
  if (profile.avatar_path) await supabase.storage.from("avatars").remove([profile.avatar_path]);
  revalidatePath("/", "layout");
}
