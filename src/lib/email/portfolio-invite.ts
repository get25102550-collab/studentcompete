/**
 * Who gets the every-two-weeks "fill in your portfolio and make it public"
 * email. Pure, so it can be unit tested; the cron job in jobs.ts loads the
 * data and sends.
 */
export const PORTFOLIO_INVITE_EVERY_DAYS = 14;
/** Wait this long after onboarding before the first one. */
export const PORTFOLIO_INVITE_AFTER_DAYS = 3;
/** Per run (the Resend free tier is 100 emails a day, shared with the other emails). */
export const PORTFOLIO_INVITE_MAX_PER_RUN = 25;

export type PortfolioCandidate = { id: string; isPublic: boolean; onboardedAt: string | null; lastSentAt: string | null };

export function planPortfolioInvites(people: PortfolioCandidate[], o: { now: Date; max?: number }) {
  const day = 86_400_000;
  // A few hours of slack so a run that starts a little early still counts.
  const resendBefore = o.now.getTime() - (PORTFOLIO_INVITE_EVERY_DAYS * 24 - 3) * 3_600_000;
  const onboardedBefore = o.now.getTime() - PORTFOLIO_INVITE_AFTER_DAYS * day;
  return people
    .filter((p) => !p.isPublic)
    .filter((p) => !!p.onboardedAt && Date.parse(p.onboardedAt) <= onboardedBefore)
    .filter((p) => !p.lastSentAt || Date.parse(p.lastSentAt) <= resendBefore)
    // Never invited first, then the longest ago; ties by who joined first.
    .sort((a, b) => (a.lastSentAt ?? "").localeCompare(b.lastSentAt ?? "") || (a.onboardedAt ?? "").localeCompare(b.onboardedAt ?? ""))
    .slice(0, o.max ?? PORTFOLIO_INVITE_MAX_PER_RUN);
}

/** Public means the switch is on and there is a link to share (public_handle). */
export const isPortfolioPublic = (p: { portfolio_public: boolean | null; public_handle: string | null }) => !!p.portfolio_public && !!p.public_handle;
