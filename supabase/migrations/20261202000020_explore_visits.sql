-- Count distinct visitors of the public /explore pages, and add them to the
-- admin usage stats (/admin/usage).
--
-- One row per visitor per day (Bangkok time). visitor is a hash: the user id
-- for signed-in users, or a random id kept in the browser's localStorage for
-- everyone else. No IP, email or browser details are stored.
-- Only the server (service role) writes or reads this table.

create table if not exists public.explore_visits (
  day date not null,
  visitor text not null check (char_length(visitor) <= 64),
  signed_in boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (day, visitor)
);
-- No policies on purpose: anon and authenticated users have no access at all.
alter table public.explore_visits enable row level security;
revoke all on public.explore_visits from anon, authenticated;

-- Same function as migration 019, plus the 'explore' section.
create or replace function public.admin_usage_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  bkk_today date := (now() at time zone 'Asia/Bangkok')::date;
  -- Gemini daily quotas reset at midnight Pacific time.
  pt_midnight timestamptz := date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
  result jsonb;
begin
  select jsonb_build_object(
    'generated_at', now(),
    'db_bytes', pg_database_size(current_database()),
    'tables', coalesce((
      select jsonb_agg(t order by t.bytes desc) from (
        select c.relname as name, pg_total_relation_size(c.oid) as bytes, greatest(c.reltuples, 0)::bigint as rows_estimate
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
        order by pg_total_relation_size(c.oid) desc limit 8
      ) t), '[]'::jsonb),
    'storage', coalesce((
      select jsonb_agg(s order by s.bucket) from (
        select o.bucket_id as bucket, count(*) as files, coalesce(sum((o.metadata->>'size')::bigint), 0) as bytes
        from storage.objects o group by o.bucket_id
      ) s), '[]'::jsonb),
    'users', (
      select jsonb_build_object(
        'total', count(*),
        'confirmed', count(*) filter (where u.email_confirmed_at is not null),
        'new_7d', count(*) filter (where u.created_at >= now() - interval '7 days'),
        'new_30d', count(*) filter (where u.created_at >= now() - interval '30 days'),
        'active_1d', count(*) filter (where u.last_sign_in_at >= now() - interval '1 day'),
        'active_7d', count(*) filter (where u.last_sign_in_at >= now() - interval '7 days'),
        'active_30d', count(*) filter (where u.last_sign_in_at >= now() - interval '30 days'))
      from auth.users u),
    'onboarded', (select count(*) from public.profiles p where p.onboarding_completed_at is not null),
    'signups_by_day', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(x.n, 0)) order by d.day)
      from (select generate_series(bkk_today - 29, bkk_today, interval '1 day')::date as day) d
      left join (
        select (u.created_at at time zone 'Asia/Bangkok')::date as day, count(*) as n
        from auth.users u where u.created_at >= now() - interval '31 days' group by 1
      ) x on x.day = d.day),
    'ai_by_day', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(x.n, 0), 'failed', coalesce(x.failed, 0)) order by d.day)
      from (select generate_series(bkk_today - 13, bkk_today, interval '1 day')::date as day) d
      left join (
        select (a.created_at at time zone 'Asia/Bangkok')::date as day, count(*) as n, count(*) filter (where not a.ok) as failed
        from public.ai_usage a where a.created_at >= now() - interval '15 days' group by 1
      ) x on x.day = d.day),
    'ai_quota_day', (
      select jsonb_build_object(
        'since', pt_midnight,
        'calls', count(*),
        'failed', count(*) filter (where not a.ok),
        'peak_per_minute', coalesce((
          select max(m.n) from (
            select count(*) as n from public.ai_usage b where b.created_at >= pt_midnight
            group by date_trunc('minute', b.created_at)) m), 0))
      from public.ai_usage a where a.created_at >= pt_midnight),
    'ai_by_feature_7d', coalesce((
      select jsonb_agg(f order by f.n desc) from (
        select a.feature, count(*) as n, count(*) filter (where not a.ok) as failed
        from public.ai_usage a where a.created_at >= now() - interval '7 days' group by a.feature
      ) f), '[]'::jsonb),
    'explore', jsonb_build_object(
      'today', (select count(*) from public.explore_visits e where e.day = bkk_today),
      'd7', (select count(distinct e.visitor) from public.explore_visits e where e.day > bkk_today - 7),
      'd30', (select count(distinct e.visitor) from public.explore_visits e where e.day > bkk_today - 30),
      'd30_signed_in', (select count(distinct e.visitor) from public.explore_visits e where e.day > bkk_today - 30 and e.signed_in),
      'all_time', (select count(distinct e.visitor) from public.explore_visits e),
      'by_day', (
        select jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(x.n, 0), 'signed_in', coalesce(x.signed_in, 0)) order by d.day)
        from (select generate_series(bkk_today - 29, bkk_today, interval '1 day')::date as day) d
        left join (
          select e.day, count(*) as n, count(*) filter (where e.signed_in) as signed_in
          from public.explore_visits e where e.day > bkk_today - 30 group by e.day
        ) x on x.day = d.day)),
    'ai_max_per_user_24h', (
      select coalesce(max(n), 0) from (
        select count(*) as n from public.ai_usage a where a.created_at >= now() - interval '1 day' group by a.user_id) t)
  ) into result;
  return result;
end;
$$;

revoke execute on function public.admin_usage_stats() from public, anon, authenticated;
grant execute on function public.admin_usage_stats() to service_role;
