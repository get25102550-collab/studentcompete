-- Occasional "invite your friends" email (ชวนเพื่อนมาสมัคร).
--   * new switch email_preferences.referral_invites, on by default, can be
--     turned off in Settings or from the link in the email
--   * new kind 'referral_invite' in the send log
-- Sent by /api/cron/email-referral at most once every 45 days per student.
-- Idempotent: safe to run more than once in the Supabase SQL Editor.

begin;

alter table public.email_preferences add column if not exists referral_invites boolean not null default true;
grant update (referral_invites) on public.email_preferences to authenticated;

alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check
  check (kind in ('announcement', 'daily_digest', 'team_invitation', 'assessment_reminder', 'team_reminder', 'saved_team', 'referral_invite', 'test'));

create index if not exists email_log_kind_user_idx on public.email_log (kind, user_id, created_at desc) where status = 'sent';

commit;

notify pgrst, 'reload schema';
