-- Fixed-window rate limits for sign-up, login, password reset and admin login.
-- Supabase Auth's own limits count by caller IP, and every call from the app
-- server comes from the hosting provider's IP, so the app counts per visitor
-- (hashed IP) and per email itself. Only the server (service role) can call it.

create table public.rate_limits (
  key text not null check (char_length(key) <= 200),
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
-- No policies on purpose: anon and authenticated users have no access at all.
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Counts one hit and returns true while the caller is within the limit.
create or replace function public.rate_limit_hit(p_key text, p_window_seconds integer, p_max integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n integer;
begin
  insert into public.rate_limits as r (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into n;
  -- Housekeeping: drop this key's finished windows.
  delete from public.rate_limits where key = p_key and window_start < w;
  return n <= p_max;
end;
$$;
revoke execute on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;

-- Explicit WITH CHECK on the avatar update policy (Postgres already reuses
-- USING when it is missing; stated so the ownership rule is visible).
drop policy if exists "avatars: owner update" on storage.objects;
create policy "avatars: owner update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
