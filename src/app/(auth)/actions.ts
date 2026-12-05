"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsFrom, type ActionState } from "@/lib/action";
import { newPasswordSchema, resetRequestSchema, signInSchema, signUpSchema, str } from "@/lib/validation";
import { safeNext } from "@/lib/safe-redirect";
import { SITE_URL } from "@/lib/env";
import { isFullNameTaken } from "@/lib/accounts";
import { clientIp, RATE_LIMITED, withinLimits, type LimitName } from "@/lib/security/rate-limit";
import { CAPTCHA_FAILED, verifyCaptcha } from "@/lib/security/captcha";
import { findReferrer } from "@/lib/referral-server";
import { isWellFormedReferralCode, normalizeReferralCode, REFERRAL_INVALID, REFERRAL_SELF } from "@/lib/referral";
import { getSessionUser } from "@/lib/auth";

/** Rate limits first (cheap, stops floods), then the CAPTCHA. Returns an error message or null. */
async function guard(fd: FormData, checks: (ip: string) => [LimitName, string][]): Promise<string | null> {
  const ip = await clientIp();
  if (!(await withinLimits(checks(ip)))) return RATE_LIMITED;
  if (!(await verifyCaptcha(fd, ip))) return CAPTCHA_FAILED;
  return null;
}

const NAME_TAKEN = "ชื่อ-นามสกุลนี้มีบัญชีอยู่แล้ว ถ้าเป็นบัญชีของคุณ ให้เข้าสู่ระบบหรือรีเซ็ตรหัสผ่าน";
const ADMIN_DENIED = "อีเมลหรือรหัสผ่านไม่ถูกต้อง หรือบัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ";
const EMAIL_TAKEN = "อีเมลนี้มีบัญชีอยู่แล้ว ลองเข้าสู่ระบบหรือรีเซ็ตรหัสผ่าน";

function authMessage(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
  if (/email not confirmed/i.test(msg)) return "กรุณายืนยันอีเมลจากลิงก์ที่เราส่งให้ก่อนเข้าสู่ระบบ";
  if (/already registered|already been registered|already exists/i.test(msg)) return EMAIL_TAKEN;
  if (/rate limit|too many/i.test(msg)) return "ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่";
  if (/database error saving new user/i.test(msg)) return NAME_TAKEN;
  if (/weak|pwned|password should/i.test(msg)) return "รหัสผ่านนี้ไม่ปลอดภัยพอ ลองใช้รหัสผ่านที่ยาวและเดายากกว่านี้";
  console.error("[auth]", msg);
  return "ดำเนินการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
}

export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse({ full_name: str(fd, "full_name"), full_name_en: str(fd, "full_name_en"), email: str(fd, "email"), password: str(fd, "password"), accept: fd.get("accept") ?? undefined });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const blocked = await guard(fd, (ip) => [["signup_ip", ip]]);
  if (blocked) return { error: blocked };
  // Optional referral code (the friend's public_handle). Checked here for a clear
  // message; the database trigger checks it again when it records the referral.
  const referralCode = normalizeReferralCode(str(fd, "referral_code"));
  if (referralCode) {
    const referrer = isWellFormedReferralCode(referralCode) ? await findReferrer(referralCode) : null;
    if (referrer === null) return { fieldErrors: { referral_code: REFERRAL_INVALID } };
    const me = await getSessionUser();
    if (referrer && me?.id === referrer) return { fieldErrors: { referral_code: REFERRAL_SELF } };
  }
  // One account per person: refuse a name that is already registered.
  if (await isFullNameTaken(parsed.data.full_name)) return { fieldErrors: { full_name: NAME_TAKEN } };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.full_name, full_name_en: parsed.data.full_name_en, ...(referralCode ? { referral_code: referralCode } : {}) }, emailRedirectTo: `${SITE_URL}/auth/callback?next=/onboarding` },
  });
  if (error) {
    const m = authMessage(error.message);
    return m === NAME_TAKEN ? { fieldErrors: { full_name: m } } : m === EMAIL_TAKEN ? { fieldErrors: { email: m } } : { error: m };
  }
  // With email confirmation on, Supabase answers a repeat sign-up for an
  // existing email with a user that has no identities instead of an error.
  if (data.user && data.user.identities?.length === 0) return { fieldErrors: { email: EMAIL_TAKEN } };
  if (data.session) { revalidatePath("/", "layout"); redirect("/onboarding"); }
  return { ok: true, message: "เราส่งลิงก์ยืนยันไปที่อีเมลของคุณแล้ว เปิดอีเมลแล้วกดลิงก์เพื่อเริ่มใช้งาน" };
}

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse({ email: str(fd, "email"), password: str(fd, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const blocked = await guard(fd, (ip) => [["login_ip", ip], ["login_email", parsed.data.email]]);
  if (blocked) return { error: blocked };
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
  const blocked = await guard(fd, (ip) => [["reset_ip", ip], ["reset_email", parsed.data.email]]);
  if (blocked) return { error: blocked };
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

/**
 * Admin sign-in. Same credentials check as signIn, then the account must be
 * listed in public.app_admins; otherwise it is signed out again with a generic
 * message (no hint about which part failed).
 */
export async function adminSignIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse({ email: str(fd, "email"), password: str(fd, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const blocked = await guard(fd, (ip) => [["admin_login_ip", ip], ["login_email", parsed.data.email]]);
  if (blocked) return { error: blocked };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: /rate limit|too many/i.test(error.message) ? authMessage(error.message) : ADMIN_DENIED };
  const { data: row } = await supabase.from("app_admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!row) {
    await supabase.auth.signOut();
    console.warn("[admin-login] non-admin sign-in attempt");
    return { error: ADMIN_DENIED };
  }
  revalidatePath("/", "layout");
  const next = safeNext(str(fd, "next"));
  redirect(next.startsWith("/admin") ? next : "/admin");
}

/**
 * Live check for the optional referral code on the sign-up form. Answers only
 * valid / not found / own code, never whose code it is.
 */
export async function checkReferralCode(raw: string): Promise<{ status: "empty" | "valid" | "invalid" | "self" | "unknown"; code?: string }> {
  const code = normalizeReferralCode(typeof raw === "string" ? raw.slice(0, 300) : "");
  if (!code) return { status: "empty" };
  if (!isWellFormedReferralCode(code)) return { status: "invalid", code };
  if (!(await withinLimits([["ref_check_ip", await clientIp()]]))) return { status: "unknown", code };
  const referrer = await findReferrer(code);
  if (referrer === undefined) return { status: "unknown", code };
  if (referrer === null) return { status: "invalid", code };
  const me = await getSessionUser();
  if (me?.id === referrer) return { status: "self", code };
  return { status: "valid", code };
}
