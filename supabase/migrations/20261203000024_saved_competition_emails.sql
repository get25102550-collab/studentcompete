-- Emails for students who saved (bookmarked) a competition:
--   1. "อย่าลืมตั้งทีม" reminder while they still have no team for it
--   2. "มีคนตั้งทีมแล้ว" when someone creates a team for it, with the
--      qualifications the team leader asked for
-- Idempotent: safe to run more than once in the Supabase SQL Editor.

begin;

-- What the team leader wants from new members (free text, optional).
alter table public.teams add column if not exists requirements text;
alter table public.teams drop constraint if exists teams_requirements_length;
alter table public.teams add constraint teams_requirements_length check (requirements is null or char_length(requirements) <= 1000);

-- One switch for both emails, on by default.
alter table public.email_preferences add column if not exists saved_competitions boolean not null default true;
grant update (saved_competitions) on public.email_preferences to authenticated;

-- Allow the two new kinds in the send log.
alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check
  check (kind in ('announcement', 'daily_digest', 'team_invitation', 'assessment_reminder', 'team_reminder', 'saved_team', 'test'));

create index if not exists competition_bookmarks_competition_idx on public.competition_bookmarks (competition_id);

commit;

notify pgrst, 'reload schema';
