-- Email notifications: per-user preferences (with an unsubscribe token),
-- admin announcements, a send log, and "published_at" on competitions and
-- camps so the daily digest knows what is new.
-- Idempotent: safe to run more than once in the Supabase SQL Editor.

begin;

-- ---------------------------------------------------------------------------
-- Preferences: one row per user, every email type on by default, each can be
-- switched off in Settings or from the link at the bottom of every email.
-- ---------------------------------------------------------------------------
create table if not exists public.email_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  admin_news boolean not null default true,          -- 1. announcements from admins
  daily_digest boolean not null default true,        -- 2. new competitions / camps (daily)
  team_updates boolean not null default true,        -- 3. team invitations + teams recruiting
  assessment_reminder boolean not null default true, -- 4. weekly assessment reminder
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  updated_at timestamptz not null default now()
);

drop trigger if exists email_preferences_updated on public.email_preferences;
create trigger email_preferences_updated before update on public.email_preferences
  for each row execute function public.set_updated_at();

alter table public.email_preferences enable row level security;
drop policy if exists "email_preferences: own read" on public.email_preferences;
create policy "email_preferences: own read" on public.email_preferences for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "email_preferences: own update" on public.email_preferences;
create policy "email_preferences: own update" on public.email_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Students may switch the four flags only; the token is never changed from the browser.
revoke insert, update, delete on public.email_preferences from anon, authenticated;
grant select on public.email_preferences to authenticated;
grant update (admin_news, daily_digest, team_updates, assessment_reminder) on public.email_preferences to authenticated;

-- A row for every existing and every new profile.
insert into public.email_preferences (user_id)
  select id from public.profiles on conflict (user_id) do nothing;

create or replace function public.create_email_preferences()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.email_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function public.create_email_preferences() from anon, authenticated, public;
drop trigger if exists profiles_email_preferences on public.profiles;
create trigger profiles_email_preferences after insert on public.profiles
  for each row execute function public.create_email_preferences();

-- ---------------------------------------------------------------------------
-- Admin announcements (written and read by admins; sent by the server).
-- ---------------------------------------------------------------------------
create table if not exists public.email_announcements (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (char_length(subject) between 3 and 150),
  body text not null check (char_length(body) between 1 and 8000),
  audience text not null default 'all' check (audience in ('all', 'high_school', 'university')),
  link_url text check (link_url is null or link_url ~* '^https://'),
  link_label text check (link_label is null or char_length(link_label) <= 40),
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  recipient_count integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table public.email_announcements enable row level security;
drop policy if exists "email_announcements: admin read" on public.email_announcements;
create policy "email_announcements: admin read" on public.email_announcements for select to authenticated
  using ((select public.is_admin()));
revoke insert, update, delete on public.email_announcements from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Send log (server only). One "sent" row per user + kind + ref, so a cron run
-- that is retried never emails anyone twice.
-- ---------------------------------------------------------------------------
create table if not exists public.email_log (
  id bigserial primary key,
  user_id uuid references auth.users (id) on delete cascade,
  kind text not null check (kind in ('announcement', 'daily_digest', 'team_invitation', 'assessment_reminder', 'test')),
  ref text not null,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  provider_id text,
  error text,
  created_at timestamptz not null default now()
);
create unique index if not exists email_log_once on public.email_log (user_id, kind, ref) where status = 'sent';
create index if not exists email_log_created_idx on public.email_log (created_at desc);
alter table public.email_log enable row level security;
drop policy if exists "email_log: admin read" on public.email_log;
create policy "email_log: admin read" on public.email_log for select to authenticated
  using ((select public.is_admin()));
revoke insert, update, delete on public.email_log from anon, authenticated;

-- Items already sent in a digest, so the same competition / camp / team is
-- never announced to the same student twice.
create table if not exists public.email_digest_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('competition', 'camp', 'team')),
  item_id uuid not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);
alter table public.email_digest_items enable row level security;
revoke all on public.email_digest_items from anon, authenticated;

-- ---------------------------------------------------------------------------
-- "When did this go live?" for competitions and camps.
-- ---------------------------------------------------------------------------
alter table public.competitions add column if not exists published_at timestamptz;
alter table public.camps add column if not exists published_at timestamptz;
-- Existing listings count as old news (not sent in the first digest).
update public.competitions set published_at = created_at where is_published and published_at is null;
update public.camps set published_at = created_at where is_published and published_at is null;
create index if not exists competitions_published_at_idx on public.competitions (published_at desc) where is_published;
create index if not exists camps_published_at_idx on public.camps (published_at desc) where is_published;

create or replace function public.stamp_published_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not old.is_published) then
    new.published_at := now();
  elsif not new.is_published then
    new.published_at := null;
  end if;
  return new;
end $$;
drop trigger if exists competitions_published_at on public.competitions;
create trigger competitions_published_at before insert or update of is_published on public.competitions
  for each row execute function public.stamp_published_at();
drop trigger if exists camps_published_at on public.camps;
create trigger camps_published_at before insert or update of is_published on public.camps
  for each row execute function public.stamp_published_at();

commit;

notify pgrst, 'reload schema';
