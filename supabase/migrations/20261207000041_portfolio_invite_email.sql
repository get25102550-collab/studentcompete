-- "Fill in your portfolio and make it public" email (ชวนกรอกพอร์ตโฟลิโอ).
--   * new switch email_preferences.portfolio_invites, on by default, can be
--     turned off in Settings or from the link in the email
--   * new kind 'portfolio_invite' in the send log
-- Sent by /api/cron/email-portfolio at most once every 14 days per student,
-- and never to students whose portfolio is already public.
-- Idempotent: safe to run more than once in the Supabase SQL Editor.

begin;

alter table public.email_preferences add column if not exists portfolio_invites boolean not null default true;
grant update (portfolio_invites) on public.email_preferences to authenticated;

alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check
  check (kind in ('announcement', 'daily_digest', 'team_invitation', 'assessment_reminder', 'team_reminder', 'saved_team', 'referral_invite', 'portfolio_invite', 'test'));

commit;

notify pgrst, 'reload schema';
