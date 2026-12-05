-- Friend referrals (ชวนเพื่อน).
--
-- * A referral code is the referrer's existing profiles.public_handle; nothing
--   new is generated.
-- * The sign-up form passes the code in the auth user metadata
--   (referral_code). A trigger on auth.users records the referral in the same
--   transaction that creates the account, so the referrer cannot be changed
--   later: there is no insert/update/delete access for app users at all.
-- * When the new account confirms its email, a second trigger marks the
--   referral successful, adds 50 points to the referrer and, at 3 successful
--   referrals, awards the Referral Badge. Unique keys make every step
--   idempotent, so a repeat can never add points twice.
-- * Referral problems never block a sign-up: errors are logged as warnings.
--
-- Safe to run more than once.

-- 1. Referrals ---------------------------------------------------------------
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users (id) on delete cascade,
  referred_user_id uuid not null references auth.users (id) on delete cascade,
  referral_code text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  constraint referrals_referred_unique unique (referred_user_id),
  constraint referrals_not_self check (referrer_id <> referred_user_id),
  constraint referrals_status_check check (status in ('pending', 'successful')),
  constraint referrals_qualified_check check ((status = 'successful') = (qualified_at is not null))
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id, created_at desc);

alter table public.referrals enable row level security;
drop policy if exists referrals_select_own on public.referrals;
create policy referrals_select_own on public.referrals for select to authenticated
  using (referrer_id = (select auth.uid()) or referred_user_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.referrals from anon, authenticated;
revoke all on public.referrals from anon;

-- 2. Points (no points system existed before; this is the only ledger) -------
create table if not exists public.point_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  points integer not null,
  transaction_type text not null,
  reference_id uuid not null,
  description text,
  created_at timestamptz not null default now(),
  constraint point_transactions_type_check check (transaction_type in ('referral_reward')),
  -- one reward per referral, ever
  constraint point_transactions_once unique (transaction_type, reference_id)
);
create index if not exists point_transactions_user_idx on public.point_transactions (user_id, created_at desc);

alter table public.point_transactions enable row level security;
drop policy if exists point_transactions_select_own on public.point_transactions;
create policy point_transactions_select_own on public.point_transactions for select to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.point_transactions from anon, authenticated;
revoke all on public.point_transactions from anon;

-- 3. Badges (one badge for now: 'referral') ---------------------------------
create table if not exists public.user_badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge text not null,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge),
  constraint user_badges_badge_check check (badge in ('referral'))
);

alter table public.user_badges enable row level security;
drop policy if exists user_badges_select_own on public.user_badges;
create policy user_badges_select_own on public.user_badges for select to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.user_badges from anon, authenticated;
revoke all on public.user_badges from anon;

-- Badges shown on a public portfolio (only when that portfolio is public).
create or replace function public.portfolio_badges(p_user uuid)
returns setof text language sql stable security definer set search_path = '' as $$
  select b.badge from public.user_badges b
  join public.profiles p on p.id = b.user_id
  where b.user_id = p_user and p.portfolio_public and p.public_handle is not null;
$$;
revoke all on function public.portfolio_badges(uuid) from public;
grant execute on function public.portfolio_badges(uuid) to anon, authenticated;

-- 4. Reward: called only by the triggers below -------------------------------
create or replace function public.qualify_referral(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_referrer uuid;
  v_count integer;
begin
  update public.referrals
     set status = 'successful', qualified_at = now()
   where referred_user_id = p_user and status = 'pending'
  returning id, referrer_id into v_id, v_referrer;
  if not found then return; end if;

  insert into public.point_transactions (user_id, points, transaction_type, reference_id, description)
  values (v_referrer, 50, 'referral_reward', v_id, 'เพื่อนที่คุณชวนสมัครและยืนยันอีเมลแล้ว')
  on conflict (transaction_type, reference_id) do nothing;

  select count(*) into v_count from public.referrals where referrer_id = v_referrer and status = 'successful';
  if v_count >= 3 then
    insert into public.user_badges (user_id, badge) values (v_referrer, 'referral')
    on conflict (user_id, badge) do nothing;
  end if;
end $$;
revoke all on function public.qualify_referral(uuid) from public, anon, authenticated;

-- 5. Record the referral when the account is created -------------------------
create or replace function public.handle_new_user_referral()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_code text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')));
  v_referrer uuid;
begin
  if v_code = '' or v_code !~ '^[a-z0-9][a-z0-9-]{2,30}$' then return new; end if;
  select id into v_referrer from public.profiles where public_handle = v_code;
  if v_referrer is null or v_referrer = new.id then return new; end if;
  insert into public.referrals (referrer_id, referred_user_id, referral_code)
  values (v_referrer, new.id, v_code)
  on conflict (referred_user_id) do nothing;
  -- Projects with email confirmation turned off create confirmed accounts.
  if new.email_confirmed_at is not null then perform public.qualify_referral(new.id); end if;
  return new;
exception when others then
  raise warning 'referral not recorded for %: %', new.id, sqlerrm;
  return new;
end $$;
drop trigger if exists on_auth_user_referral on auth.users;
create trigger on_auth_user_referral after insert on auth.users
  for each row execute function public.handle_new_user_referral();

-- 6. Qualify the referral when the email is confirmed ------------------------
create or replace function public.handle_user_email_confirmed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.qualify_referral(new.id);
  return new;
exception when others then
  raise warning 'referral reward failed for %: %', new.id, sqlerrm;
  return new;
end $$;
drop trigger if exists on_auth_user_email_confirmed on auth.users;
create trigger on_auth_user_email_confirmed after update on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_user_email_confirmed();

-- 7. Referral history for the signed-in referrer ----------------------------
-- Only the name other students already see (display_name) and the status;
-- never email or any other private field.
create or replace function public.my_referrals()
returns table (id uuid, name text, status text, created_at timestamptz, qualified_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, public.display_name(p.full_name, p.username, p.show_username), r.status, r.created_at, r.qualified_at
  from public.referrals r
  left join public.profiles p on p.id = r.referred_user_id
  where r.referrer_id = auth.uid()
  order by r.created_at desc
  limit 200;
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- Check the trigger functions are not callable through the API.
revoke all on function public.handle_new_user_referral() from public, anon, authenticated;
revoke all on function public.handle_user_email_confirmed() from public, anon, authenticated;
