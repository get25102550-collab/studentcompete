import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { isWellFormedReferralCode, normalizeReferralCode, referralUrl } from "@/lib/referral";
import { toEnglish } from "@/lib/i18n/translate";

const sql = fs.readFileSync("supabase/migrations/20261206000036_referrals.sql", "utf8");

describe("referral code", () => {
  it("normalises typed codes and pasted links", () => {
    expect(normalizeReferralCode("  Student25 ")).toBe("student25");
    expect(normalizeReferralCode("@somchai-j")).toBe("somchai-j");
    expect(normalizeReferralCode("https://studentcompete.online/signup?ref=somchai-j")).toBe("somchai-j");
    expect(normalizeReferralCode("https://x.dev/register?utm=1&ref=Mint-K#top")).toBe("mint-k");
    expect(normalizeReferralCode("   ")).toBeNull();
    expect(normalizeReferralCode(undefined)).toBeNull();
  });
  it("accepts only public_handle-shaped codes", () => {
    expect(isWellFormedReferralCode("student25")).toBe(true);
    expect(isWellFormedReferralCode("ab")).toBe(false);
    expect(isWellFormedReferralCode("-abc")).toBe(false);
    expect(isWellFormedReferralCode("a b c")).toBe(false);
    expect(isWellFormedReferralCode("x'; drop table")).toBe(false);
  });
  it("builds the link from the current origin", () => {
    expect(referralUrl("https://preview.example.app/", "student25")).toBe("https://preview.example.app/signup?ref=student25");
  });
});

describe("referral migration guards", () => {
  it("one referrer per account, one reward per referral, one badge", () => {
    expect(sql).toMatch(/referrals_referred_unique unique \(referred_user_id\)/);
    expect(sql).toMatch(/referrals_not_self check \(referrer_id <> referred_user_id\)/);
    expect(sql).toMatch(/point_transactions_once unique \(transaction_type, reference_id\)/);
    expect(sql).toMatch(/primary key \(user_id, badge\)/);
  });
  it("app users can only read their own rows, never write", () => {
    for (const t of ["referrals", "point_transactions", "user_badges"]) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke insert, update, delete, truncate on public.${t} from anon, authenticated`);
      expect(sql).not.toMatch(new RegExp(`create policy \\w+ on public\\.${t} for (insert|update|delete|all)`));
    }
    expect(sql).toContain("revoke all on function public.qualify_referral(uuid) from public, anon, authenticated");
  });
  it("rewards only on email confirmation", () => {
    expect(sql).toMatch(/when \(old\.email_confirmed_at is null and new\.email_confirmed_at is not null\)/);
  });
});

describe("referral wording", () => {
  it("has English for the main UI strings", () => {
    for (const th of ["เชิญเพื่อนมาสิ!", "คัดลอกลิงก์เรียบร้อยแล้ว!", "รอยืนยันอีเมล", "สิทธิพิเศษอื่น ๆ กำลังจะมา!", "กรอกรหัสแนะนำของเพื่อน"])
      expect(toEnglish(th), th).not.toBeNull();
    expect(toEnglish("รอยืนยันอีเมลอีก 2 คน")).toBe("2 waiting for email confirmation");
  });
});
