import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { isPortfolioPublic, planPortfolioInvites, PORTFOLIO_INVITE_MAX_PER_RUN } from "@/lib/email/portfolio-invite";
import { portfolioInviteEmail } from "@/lib/email/templates";

const now = new Date("2026-12-20T10:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const person = (id: string, o: Partial<{ isPublic: boolean; onboardedAt: string | null; lastSentAt: string | null }> = {}) =>
  ({ id, isPublic: false, onboardedAt: daysAgo(30), lastSentAt: null, ...o });

describe("portfolio invite plan", () => {
  it("never emails students whose portfolio is already public", () => {
    expect(planPortfolioInvites([person("a", { isPublic: true }), person("b")], { now }).map((p) => p.id)).toEqual(["b"]);
  });
  it("sends at most once every 14 days", () => {
    const plan = planPortfolioInvites([person("a", { lastSentAt: daysAgo(10) }), person("b", { lastSentAt: daysAgo(14) })], { now });
    expect(plan.map((p) => p.id)).toEqual(["b"]);
  });
  it("waits 3 days after onboarding", () => {
    expect(planPortfolioInvites([person("a", { onboardedAt: daysAgo(1) }), person("b", { onboardedAt: null })], { now })).toEqual([]);
  });
  it("never-invited first, then longest ago, capped per run", () => {
    const plan = planPortfolioInvites([person("old", { lastSentAt: daysAgo(40) }), person("new"), person("older", { lastSentAt: daysAgo(60) })], { now });
    expect(plan.map((p) => p.id)).toEqual(["new", "older", "old"]);
    const many = Array.from({ length: 60 }, (_, i) => person(`p${i}`));
    expect(planPortfolioInvites(many, { now })).toHaveLength(PORTFOLIO_INVITE_MAX_PER_RUN);
  });
  it("public needs the switch and a link", () => {
    expect(isPortfolioPublic({ portfolio_public: true, public_handle: "mint-k" })).toBe(true);
    expect(isPortfolioPublic({ portfolio_public: true, public_handle: null })).toBe(false);
    expect(isPortfolioPublic({ portfolio_public: false, public_handle: "mint-k" })).toBe(false);
  });
});

describe("portfolio invite email", () => {
  const c = { name: "<b>มายด์</b>", siteUrl: "https://studentcompete.online", prefsUrl: "https://x/p", unsubscribeUrl: "https://x/u" };
  it("an empty portfolio points to /portfolio, escapes the name", () => {
    const r = portfolioInviteEmail({ ...c, items: 0, hasBio: false, hasHandle: false, discoverable: false });
    expect(r.html).toContain("https://studentcompete.online/portfolio");
    expect(r.html).toContain("ใส่ชื่อภาษาอังกฤษ");
    expect(r.html).not.toContain("<b>มายด์</b>");
    expect(r.text).toContain("[ ] เพิ่มผลงานในพอร์ตโฟลิโอ");
  });
  it("a filled portfolio points to the privacy settings", () => {
    const r = portfolioInviteEmail({ ...c, items: 4, hasBio: true, hasHandle: true, discoverable: true });
    expect(r.subject).toContain("เปิดพอร์ตโฟลิโอสาธารณะ");
    expect(r.html).toContain("/settings#privacy");
    expect(r.html).toContain("4 รายการ");
    expect(r.html).not.toContain("ใส่ชื่อภาษาอังกฤษ");
    expect(r.text).toContain("[x] เพิ่มผลงานในพอร์ตโฟลิโอ");
  });
});

describe("portfolio invite migration", () => {
  const sql = fs.readFileSync("supabase/migrations/20261207000041_portfolio_invite_email.sql", "utf8");
  it("keeps every earlier email kind and adds the new switch", () => {
    for (const k of ["announcement", "daily_digest", "team_invitation", "assessment_reminder", "team_reminder", "saved_team", "referral_invite", "portfolio_invite", "test"]) expect(sql).toContain(`'${k}'`);
    expect(sql).toMatch(/add column if not exists portfolio_invites boolean not null default true/);
  });
  it("cron is scheduled", () => {
    expect(fs.readFileSync("vercel.json", "utf8")).toContain("/api/cron/email-portfolio");
  });
});
