"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom, type ActionState } from "@/lib/action";
import { newPasswordSchema, resetRequestSchema, signInSchema, signUpSchema, str } from "@/lib/validation";
import { safeNext } from "@/lib/safe-redirect";
import { SITE_URL } from "@/lib/env";

function authMessage(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
  if (/email not confirmed/i.test(msg)) return "กรุณายืนยันอีเมลจากลิงก์ที่เราส่งให้ก่อนเข้าสู่ระบบ";
  if (/already registered|already been registered/i.test(msg)) return "อีเมลนี้ลงทะเบียนแล้ว ลองเข้าสู่ระบบหรือรีเซ็ตรหัสผ่าน";
  if (/rate limit|too many/i.test(msg)) return "ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่";
  if (/weak|pwned|password should/i.test(msg)) return "รหัสผ่านนี้ไม่ปลอดภัยพอ ลองใช้รหัสผ่านที่ยาวและเดายากกว่านี้";
  console.error("[auth]", msg);
  return "ดำเนินการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
}

export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse({ full_name: str(fd, "full_name"), email: str(fd, "email"), password: str(fd, "password"), accept: fd.get("accept") ?? undefined });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.full_name }, emailRedirectTo: `${SITE_URL}/auth/callback?next=/onboarding` },
  });
  if (error) return { error: authMessage(error.message) };
  if (data.session) { revalidatePath("/", "layout"); redirect("/onboarding"); }
  return { ok: true, message: "เราส่งลิงก์ยืนยันไปที่อีเมลของคุณแล้ว เปิดอีเมลแล้วกดลิงก์เพื่อเริ่มใช้งาน" };
}

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse({ email: str(fd, "email"), password: str(fd, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: authMessage(error.message) };
  revalidatePath("/", "layout");
  redirect(safeNext(str(fd, "next")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login?signed_out=1");
}

export async function requestPasswordReset(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = resetRequestSchema.safeParse({ email: str(fd, "email") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${SITE_URL}/auth/callback?next=/reset-password`,
  });
  if (error && /rate limit|too many/i.test(error.message)) return { error: authMessage(error.message) };
  // Same answer whether or not the email exists (no account enumeration).
  return { ok: true, message: "ถ้ามีบัญชีที่ใช้อีเมลนี้ เราได้ส่งลิงก์ตั้งรหัสผ่านใหม่ให้แล้ว ลิงก์ใช้ได้ภายในเวลาจำกัด" };
}

export async function updatePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = newPasswordSchema.safeParse({ password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "ลิงก์หมดอายุหรือไม่ถูกต้อง ขอลิงก์ตั้งรหัสผ่านใหม่อีกครั้ง" };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: authMessage(error.message) };
  redirect("/dashboard?password_updated=1");
}
