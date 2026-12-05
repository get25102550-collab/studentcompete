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

import { planReferralInvites, REFERRAL_INVITE_MAX_PER_RUN } from "@/lib/email/referral-invite";
import { referralInviteEmail } from "@/lib/email/templates";

describe("referral invite email", () => {
  const now = new Date("2027-01-31T11:00:00Z");
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  const base = { handle: "mint-k", onboardedAt: ago(30), successful: 0, lastSentAt: null as string | null };

  it("waits a week after onboarding, every 45 days, and stops at the badge", () => {
    const plan = planReferralInvites([
      { ...base, id: "new", onboardedAt: ago(3) },
      { ...base, id: "fresh" },
      { ...base, id: "recent", lastSentAt: ago(20) },
      { ...base, id: "due", lastSentAt: ago(46) },
      { ...base, id: "done", successful: 3 },
      { ...base, id: "nohandle", handle: null },
    ], { now, badgeAt: 3 });
    expect(plan.map((p) => p.id)).toEqual(["fresh", "due"]);
  });
  it("caps each run", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ ...base, id: String(i) }));
    expect(planReferralInvites(many, { now, badgeAt: 3 })).toHaveLength(REFERRAL_INVITE_MAX_PER_RUN);
  });
  it("shows the link, code and progress, escaped", () => {
    const r = referralInviteEmail({ name: "มายด์", siteUrl: "https://x.dev", prefsUrl: "https://x.dev/p", unsubscribeUrl: "https://x.dev/u",
      link: "https://x.dev/signup?ref=mint-k", code: "mint-k", successful: 2, points: 100, badgeAt: 3 });
    expect(r.subject).toBe("ชวนเพื่อนอีก 1 คน รับ Referral Badge");
    expect(r.html).toContain("https://x.dev/signup?ref=mint-k");
    expect(r.html).toContain("2 จาก 3 คน");
    expect(r.text).toContain("รหัสแนะนำ: mint-k");
    expect(r.html).toContain("https://x.dev/u");
  });
});
