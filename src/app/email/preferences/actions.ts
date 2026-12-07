"use server";
import type { ActionState } from "@/lib/action";
import { bool, str } from "@/lib/validation";
import { PREF_FOR } from "@/lib/email/jobs";
import { isKind, updatePrefsByToken } from "@/lib/email/preferences";

const FAIL = "ลิงก์นี้ใช้ไม่ได้แล้ว เข้าสู่ระบบแล้วไปที่หน้าตั้งค่าเพื่อเปลี่ยนการรับอีเมล";

export async function savePrefsByToken(_: ActionState, fd: FormData): Promise<ActionState> {
  const ok = await updatePrefsByToken(str(fd, "t"), {
    admin_news: bool(fd, "admin_news"), daily_digest: bool(fd, "daily_digest"),
    team_updates: bool(fd, "team_updates"), assessment_reminder: bool(fd, "assessment_reminder"),
    saved_competitions: bool(fd, "saved_competitions"), referral_invites: bool(fd, "referral_invites"), portfolio_invites: bool(fd, "portfolio_invites"),
  });
  return ok ? { ok: true, message: "บันทึกการตั้งค่าอีเมลแล้ว" } : { error: FAIL };
}

export async function unsubscribeByToken(_: ActionState, fd: FormData): Promise<ActionState> {
  const k = str(fd, "kind");
  const patch = k === "all"
    ? { admin_news: false, daily_digest: false, team_updates: false, assessment_reminder: false, saved_competitions: false, referral_invites: false, portfolio_invites: false }
    : isKind(k) ? { [PREF_FOR[k]]: false } : null;
  if (!patch) return { error: FAIL };
  const ok = await updatePrefsByToken(str(fd, "t"), patch);
  return ok ? { ok: true, message: k === "all" ? "เลิกรับอีเมลแจ้งเตือนทั้งหมดแล้ว" : "เลิกรับอีเมลประเภทนี้แล้ว" } : { error: FAIL };
}
