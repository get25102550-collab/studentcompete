-- Active users and 7-day retention for the admin usage page (/admin/usage).
--
-- Before this migration the only per-user signal was auth.users.last_sign_in_at,
-- which changes only when someone types their password (or uses a magic link).
-- A student who stays signed in and comes back every day never updates it, so
-- it cannot tell whether people return.
--
-- user_activity_days keeps one row per user per day (Bangkok time) on which the
-- user opened any signed-in page. The proxy calls touch_activity() at most once
-- per browser per day (a cookie remembers the day), so it costs one tiny insert
-- per active user per day. Only the user id and the date are stored.
--
-- Rows that existed before tracking started are backfilled from auth.users
-- (sign-up day and last sign-in day, source 'backfill'). For users who signed up
-- before this migration the numbers are therefore a lower bound; from the day
-- this runs on, every visit counts.
--
-- Safe to run more than once.

create table if not exists public.user_activity_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  source text not null default 'visit' check (source in ('visit', 'backfill')),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index if not exists user_activity_days_day_idx on public.user_activity_days (day);

-- No policies on purpose: app users cannot read or write rows directly.
alter table public.user_activity_days enable row level security;
revoke all on public.user_activity_days from anon, authenticated;

-- Called by the signed-in user (through the proxy). Records today for auth.uid() only.
create or replace function public.touch_activity()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.user_activity_days (user_id, day, source)
  values (auth.uid(), (now() at time zone 'Asia/Bangkok')::date, 'visit')
  on conflict (user_id, day) do update set source = 'visit' where public.user_activity_days.source = 'backfill';
end;
$$;
revoke execute on function public.touch_activity() from public, anon;
grant execute on function public.touch_activity() to authenticated;

-- Backfill what auth.users already knows.
insert into public.user_activity_days (user_id, day, source)
select u.id, (u.created_at at time zone 'Asia/Bangkok')::date, 'backfill' from auth.users u
on conflict (user_id, day) do nothing;
insert into public.user_activity_days (user_id, day, source)
select u.id, (u.last_sign_in_at at time zone 'Asia/Bangkok')::date, 'backfill' from auth.users u
where u.last_sign_in_at is not null
on conflict (user_id, day) do nothing;

-- Engagement numbers for /admin/usage. Service role only.
--   active          distinct users with activity today / last 7 / last 30 days
--   returned        users active on any day after their sign-up day
--   d7              users signed up at least 7 days ago, and those active on
--                   day 7 after sign-up or later ("still coming back after a week")
--   cohorts         the same, per sign-up week (Monday start), last 8 weeks
--   by_day          daily active users for 30 days, split into new (signed up
--                   that day) and returning
create or replace function public.admin_engagement_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  bkk_today date := (now() at time zone 'Asia/Bangkok')::date;
  result jsonb;
begin
  with users as (
    select u.id, (u.created_at at time zone 'Asia/Bangkok')::date as signup_day
    from auth.users u
  ), per_user as (
    select us.id, us.signup_day,
      exists (select 1 from public.user_activity_days a where a.user_id = us.id and a.day > us.signup_day) as returned,
      exists (select 1 from public.user_activity_days a where a.user_id = us.id and a.day >= us.signup_day + 7) as d7
    from users us
  )
  select jsonb_build_object(
    'generated_at', now(),
    'tracking_since', (select min(a.day) from public.user_activity_days a where a.source = 'visit'),
    'active', jsonb_build_object(
      'today', (select count(*) from public.user_activity_days a where a.day = bkk_today),
      'd7', (select count(distinct a.user_id) from public.user_activity_days a where a.day > bkk_today - 7),
      'd30', (select count(distinct a.user_id) from public.user_activity_days a where a.day > bkk_today - 30)),
    'returned', jsonb_build_object(
      'eligible', (select count(*) from per_user p where p.signup_day < bkk_today),
      'n', (select count(*) from per_user p where p.signup_day < bkk_today and p.returned)),
    'd7', jsonb_build_object(
      'eligible', (select count(*) from per_user p where p.signup_day <= bkk_today - 7),
      'n', (select count(*) from per_user p where p.signup_day <= bkk_today - 7 and p.d7)),
    'cohorts', coalesce((
      select jsonb_agg(c order by c.week desc) from (
        select date_trunc('week', p.signup_day)::date as week,
          count(*) as size,
          count(*) filter (where p.returned) as returned,
          count(*) filter (where p.signup_day <= bkk_today - 7) as d7_eligible,
          count(*) filter (where p.signup_day <= bkk_today - 7 and p.d7) as d7
        from per_user p
        where p.signup_day >= date_trunc('week', bkk_today)::date - 49
        group by 1
      ) c), '[]'::jsonb),
    'by_day', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(x.n, 0), 'new', coalesce(x.new, 0)) order by d.day)
      from (select generate_series(bkk_today - 29, bkk_today, interval '1 day')::date as day) d
      left join (
        select a.day, count(*) as n, count(*) filter (where us.signup_day = a.day) as new
        from public.user_activity_days a join users us on us.id = a.user_id
        where a.day > bkk_today - 30 group by a.day
      ) x on x.day = d.day)
  ) into result;
  return result;
end;
$$;

revoke execute on function public.admin_engagement_stats() from public, anon, authenticated;
grant execute on function public.admin_engagement_stats() to service_role;
