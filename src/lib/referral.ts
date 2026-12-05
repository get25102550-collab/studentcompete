/**
 * Friend referrals. A referral code is the referrer's existing
 * profiles.public_handle; the database (migration 36) records the referral
 * when the account is created and gives the reward when the email is confirmed.
 */
export const REFERRAL_POINTS = 50;
export const REFERRAL_BADGE_AT = 3;
/** Same pattern as profiles.public_handle. */
export const REFERRAL_CODE_RE = /^[a-z0-9][a-z0-9-]{2,30}$/;

export const REFERRAL_INVALID = "ไม่พบรหัสแนะนำนี้ ลองตรวจตัวสะกดอีกครั้ง หรือเว้นว่างไว้ถ้าไม่มีรหัส";
export const REFERRAL_SELF = "ใช้รหัสแนะนำของตัวเองไม่ได้";

/** Lower-cased and trimmed; null when empty. A pasted referral link also works. */
export function normalizeReferralCode(raw: string | null | undefined): string | null {
  let v = (raw ?? "").trim();
  if (!v) return null;
  const m = v.match(/[?&]ref=([^&#\s]+)/i);
  if (m) { try { v = decodeURIComponent(m[1]); } catch { v = m[1]; } }
  v = v.replace(/^@/, "").trim().toLowerCase();
  return v || null;
}

export function isWellFormedReferralCode(code: string) {
  return REFERRAL_CODE_RE.test(code);
}

/** The link a student shares. Signup lives at /signup; /register redirects there. */
export function referralUrl(origin: string, code: string) {
  return `${origin.replace(/\/$/, "")}/signup?ref=${encodeURIComponent(code)}`;
}
