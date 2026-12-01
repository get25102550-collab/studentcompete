-- Academic camps (ค่ายวิชาการ): a second public listing that works like
-- competitions. Admins curate; visitors see published camps only.
-- Idempotent: safe to run more than once in the Supabase SQL Editor.

begin;

create table if not exists public.camps (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 200),
  organizer text not null check (char_length(organizer) between 2 and 200),
  category text not null check (char_length(category) between 2 and 60),
  description text check (description is null or char_length(description) <= 4000),
  deadline date,                -- last day to apply
  starts_on date,               -- first day of the camp
  ends_on date,                 -- last day of the camp
  eligibility_levels public.education_level[] not null default '{high_school,university}',
  min_year smallint check (min_year is null or min_year between 1 and 8),
  max_year smallint check (max_year is null or max_year between 1 and 8),
  eligibility_note text check (eligibility_note is null or char_length(eligibility_note) <= 500),
  fee integer check (fee is null or fee >= 0),           -- baht; 0 = free, null = not stated
  seats integer check (seats is null or seats > 0),      -- places available
  location_type public.location_type not null default 'onsite',
  location text check (location is null or char_length(location) <= 200),
  official_url text not null check (official_url ~* '^https?://'),
  poster_url text check (poster_url ~* '^https://'),
  is_published boolean not null default false,
  source_checked_at date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint camps_dates check (ends_on is null or starts_on is null or ends_on >= starts_on),
  constraint camps_years check (min_year is null or max_year is null or min_year <= max_year),
  constraint camps_publish_checked check (not is_published or source_checked_at is not null)
);
create index if not exists camps_deadline_idx on public.camps (deadline);
create index if not exists camps_published_idx on public.camps (is_published, category);

drop trigger if exists camps_updated on public.camps;
create trigger camps_updated before update on public.camps
  for each row execute function public.set_updated_at();

create table if not exists public.camp_bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  camp_id uuid not null references public.camps (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, camp_id)
);
create index if not exists camp_bookmarks_camp_idx on public.camp_bookmarks (camp_id);

-- Row-level security -------------------------------------------------------
alter table public.camps enable row level security;
alter table public.camp_bookmarks enable row level security;

drop policy if exists "camps: read published" on public.camps;
create policy "camps: read published" on public.camps for select to anon, authenticated
  using (is_published or (select public.is_admin()));
drop policy if exists "camps: admin insert" on public.camps;
create policy "camps: admin insert" on public.camps for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists "camps: admin update" on public.camps;
create policy "camps: admin update" on public.camps for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "camps: admin delete" on public.camps;
create policy "camps: admin delete" on public.camps for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "camp_bookmarks: own read" on public.camp_bookmarks;
create policy "camp_bookmarks: own read" on public.camp_bookmarks for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "camp_bookmarks: own insert" on public.camp_bookmarks;
create policy "camp_bookmarks: own insert" on public.camp_bookmarks for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.camps c where c.id = camp_id and c.is_published));
drop policy if exists "camp_bookmarks: own delete" on public.camp_bookmarks;
create policy "camp_bookmarks: own delete" on public.camp_bookmarks for delete to authenticated
  using (user_id = (select auth.uid()));

-- Table grants: visitors read only; writes go through the policies above.
revoke all on public.camps, public.camp_bookmarks from anon;
grant select on public.camps to anon;
grant select, insert, update, delete on public.camps to authenticated;
grant select, insert, delete on public.camp_bookmarks to authenticated;
revoke update on public.camp_bookmarks from authenticated;

commit;

notify pgrst, 'reload schema';
