/**
 * Who gets the occasional "invite your friends" email. Pure, so it can be
 * unit tested; the cron job in jobs.ts loads the data and sends.
 */
export const REFERRAL_INVITE_EVERY_DAYS = 45;
/** Wait this long after onboarding before the first one. */
export const REFERRAL_INVITE_AFTER_DAYS = 7;
/** Per run (the Resend free tier is 100 emails a day, shared with the other emails; also keeps 45 days of log rows under the 1,000-row API limit). */
export const REFERRAL_INVITE_MAX_PER_RUN = 20;

export type InviteCandidate = { id: string; handle: string | null; onboardedAt: string | null; successful: number; lastSentAt: string | null };

export function planReferralInvites(people: InviteCandidate[], o: { now: Date; badgeAt: number; max?: number }) {
  const day = 86_400_000;
  // A few hours of slack so a run that starts a little early still counts.
  const resendBefore = o.now.getTime() - (REFERRAL_INVITE_EVERY_DAYS * 24 - 3) * 3_600_000;
  const onboardedBefore = o.now.getTime() - REFERRAL_INVITE_AFTER_DAYS * day;
  return people
    .filter((p) => !!p.handle && !!p.onboardedAt && Date.parse(p.onboardedAt) <= onboardedBefore)
    .filter((p) => p.successful < o.badgeAt)
    .filter((p) => !p.lastSentAt || Date.parse(p.lastSentAt) <= resendBefore)
    // Never invited first, then the longest ago; ties by who joined first.
    .sort((a, b) => (a.lastSentAt ?? "").localeCompare(b.lastSentAt ?? "") || (a.onboardedAt ?? "").localeCompare(b.onboardedAt ?? ""))
    .slice(0, o.max ?? REFERRAL_INVITE_MAX_PER_RUN);
}
