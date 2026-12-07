"use server";
import { updateWithoutMissingPrefs } from "@/lib/email/preferences";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOnboardedUser, requireUser } from "@/lib/auth";
import { DELETE_CONFIRM_WORD } from "@/lib/accounts-shared";
import { fieldErrorsFrom, friendlyDbError, type ActionState } from "@/lib/action";
import { bool, newPasswordSchema, privacySchema, str } from "@/lib/validation";

export async function updatePrivacy(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, profile } = await requireOnboardedUser();
  const parsed = privacySchema.safeParse({ is_discoverable: bool(fd, "is_discoverable"), portfolio_public: bool(fd, "portfolio_public"), show_skills_public: bool(fd, "show_skills_public") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  // The link name is generated from the English name (database trigger), never typed.
  if (parsed.data.portfolio_public && !profile.public_handle) return { fieldErrors: { public_handle: "เพิ่มชื่อภาษาอังกฤษที่หน้าโปรไฟล์ก่อน ระบบจะสร้างลิงก์ให้อัตโนมัติ" } };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "บันทึกการตั้งค่าความเป็นส่วนตัวแล้ว" };
}

export async function updateEmailPrefs(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const supabase = await createClient();
  const { data, error } = await updateWithoutMissingPrefs({
    admin_news: bool(fd, "admin_news"), daily_digest: bool(fd, "daily_digest"),
    team_updates: bool(fd, "team_updates"), assessment_reminder: bool(fd, "assessment_reminder"),
    saved_competitions: bool(fd, "saved_competitions"), referral_invites: bool(fd, "referral_invites"), portfolio_invites: bool(fd, "portfolio_invites"),
  }, (p) => supabase.from("email_preferences").update(p as never).eq("user_id", user.id).select("user_id"));
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "ยังบันทึกการตั้งค่าอีเมลไม่ได้ กรุณาลองใหม่ภายหลัง" };
  return { ok: true, message: "บันทึกการตั้งค่าอีเมลแล้ว" };
}

export async function changePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const current = str(fd, "current");
  if (!current) return { fieldErrors: { current: "กรอกรหัสผ่านปัจจุบัน" } };
  const parsed = newPasswordSchema.safeParse({ password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  // Re-verify the current password before changing it.
  const check = await supabase.auth.signInWithPassword({ email: user.email!, password: current });
  if (check.error) return { fieldErrors: { current: "รหัสผ่านปัจจุบันไม่ถูกต้อง" } };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: /same|different/i.test(error.message) ? "รหัสผ่านใหม่ต้องไม่ซ้ำรหัสเดิม" : "เปลี่ยนรหัสผ่านไม่สำเร็จ ลองใหม่อีกครั้ง" };
  return { ok: true, message: "เปลี่ยนรหัสผ่านแล้ว" };
}


/**
 * Permanently delete the signed-in user's account. Requires the current
 * password and a typed confirmation. Personal data is removed through
 * ON DELETE CASCADE from auth.users; shared team records keep their content
 * with the author cleared. Teams the user owns are deleted with the account.
 */
export async function deleteAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (str(fd, "confirm_text") !== DELETE_CONFIRM_WORD) return { fieldErrors: { confirm_text: `พิมพ์คำว่า “${DELETE_CONFIRM_WORD}” ให้ตรงเพื่อยืนยัน` } };
  const password = str(fd, "password");
  if (!password) return { fieldErrors: { password: "กรอกรหัสผ่านเพื่อยืนยันว่าเป็นคุณ" } };
  const supabase = await createClient();
  const check = await supabase.auth.signInWithPassword({ email: user.email!, password });
  if (check.error) return { fieldErrors: { password: "รหัสผ่านไม่ถูกต้อง" } };

  let admin;
  try { admin = createAdminClient(); } catch { return { error: "ระบบยังไม่พร้อมลบบัญชี กรุณาติดต่อผู้ดูแล" }; }

  // Remove the user's own files (stored under <user id>/ in each private bucket).
  for (const bucket of ["avatars", "portfolio"] as const) {
    const { data: files } = await admin.storage.from(bucket).list(user.id, { limit: 1000 });
    if (files?.length) await admin.storage.from(bucket).remove(files.map((f) => `${user.id}/${f.name}`));
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("[delete-account]", error.message);
    return { error: "ลบบัญชีไม่สำเร็จ กรุณาลองใหม่อีกครั้ง หรือติดต่อผู้ดูแล" };
  }
  // The session is now invalid; just clear the cookies on this browser.
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/login?account_deleted=1");
}
