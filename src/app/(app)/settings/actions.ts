"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOnboardedUser } from "@/lib/auth";
import { fieldErrorsFrom, friendlyDbError, type ActionState } from "@/lib/action";
import { bool, newPasswordSchema, privacySchema, str } from "@/lib/validation";

export async function updatePrivacy(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireOnboardedUser();
  const parsed = privacySchema.safeParse({ is_discoverable: bool(fd, "is_discoverable"), portfolio_public: bool(fd, "portfolio_public"), show_skills_public: bool(fd, "show_skills_public"), public_handle: str(fd, "public_handle") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  if (parsed.data.portfolio_public && !parsed.data.public_handle) return { fieldErrors: { public_handle: "ตั้งชื่อลิงก์ก่อนเปิด portfolio สาธารณะ" } };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return error.code === "23505" ? { fieldErrors: { public_handle: "ชื่อลิงก์นี้มีคนใช้แล้ว" } } : { error: friendlyDbError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "บันทึกการตั้งค่าความเป็นส่วนตัวแล้ว" };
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
