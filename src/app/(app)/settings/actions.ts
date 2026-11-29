"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOnboardedUser, requireUser } from "@/lib/auth";
import { DELETE_CONFIRM_WORD } from "@/lib/accounts-shared";
import { withinLimits } from "@/lib/security/rate-limit";
import { fieldErrorsFrom, friendlyDbError, type ActionState } from "@/lib/action";
import { bool, newPasswordSchema, portfolioAttachmentSchema, privacySchema, str } from "@/lib/validation";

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

// ---------------------------------------------------------------------------
// Full portfolio attachment (external link and/or PDF)
// ---------------------------------------------------------------------------
const PDF_MAX = 10 * 1024 * 1024;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/**
 * Step 1 of a PDF upload: hand the browser a one-time signed upload URL for a
 * fresh path inside the signed-in user's own folder. The file goes straight to
 * Storage, so it isn't limited by the serverless request size.
 */
export async function startPortfolioPdfUpload(size: number): Promise<{ path: string; token: string } | { error: string }> {
  const { user } = await requireOnboardedUser();
  if (!Number.isFinite(size) || size <= 0) return { error: "เลือกไฟล์ PDF" };
  if (size > PDF_MAX) return { error: "ไฟล์ PDF ต้องมีขนาดไม่เกิน 10 MB" };
  if (!(await withinLimits([["portfolio_upload_user", user.id]]))) return { error: "อัปโหลดบ่อยเกินไป ลองใหม่ในอีกสักครู่" };
  const supabase = await createClient();
  const path = `${user.id}/${randomUUID()}.pdf`;
  const { data, error } = await supabase.storage.from("portfolio").createSignedUploadUrl(path);
  if (error || !data) return { error: "เริ่มอัปโหลดไม่สำเร็จ ลองใหม่อีกครั้ง" };
  return { path: data.path, token: data.token };
}

/** Step 2: save the link and/or the uploaded PDF on the profile. */
export async function savePortfolioAttachment(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, profile } = await requireOnboardedUser();
  const parsed = portfolioAttachmentSchema.safeParse({ portfolio_url: str(fd, "portfolio_url") });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };
  const supabase = await createClient();
  const current = (profile as { portfolio_file_path?: string | null }).portfolio_file_path ?? null;
  const uploaded = str(fd, "uploaded_path");
  const removeFile = bool(fd, "remove_file");
  let nextPath = removeFile ? null : current;

  if (uploaded) {
    // Only accept a path in the user's own folder in the exact shape step 1 creates.
    if (!new RegExp(`^${user.id}/${UUID}\\.pdf$`).test(uploaded)) return { fieldErrors: { file: "ไฟล์ไม่ถูกต้อง อัปโหลดใหม่อีกครั้ง" } };
    const { data: blob, error: dlErr } = await supabase.storage.from("portfolio").download(uploaded);
    if (dlErr || !blob) return { fieldErrors: { file: "ไม่พบไฟล์ที่อัปโหลด ลองใหม่อีกครั้ง" } };
    const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46; // %PDF
    if (!isPdf || blob.size > PDF_MAX) {
      await supabase.storage.from("portfolio").remove([uploaded]);
      return { fieldErrors: { file: isPdf ? "ไฟล์ PDF ต้องมีขนาดไม่เกิน 10 MB" : "ไฟล์นี้ไม่ใช่ PDF" } };
    }
    nextPath = uploaded;
  }

  const { error } = await supabase.from("profiles")
    .update({ portfolio_url: parsed.data.portfolio_url ?? null, portfolio_file_path: nextPath })
    .eq("id", user.id);
  if (error) {
    if (uploaded) await supabase.storage.from("portfolio").remove([uploaded]);
    return { error: friendlyDbError(error) };
  }
  if (current && current !== nextPath) await supabase.storage.from("portfolio").remove([current]);
  revalidatePath("/", "layout");
  return { ok: true, message: "บันทึก portfolio ฉบับเต็มแล้ว" };
}
