-- One account per person: the same full name (ignoring case and extra spaces)
-- cannot be registered twice. Email uniqueness is already enforced by Supabase Auth.

create or replace function public.normalize_name(n text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select nullif(lower(regexp_replace(btrim(coalesce(n, '')), '\s+', ' ', 'g')), '');
$$;

-- Stop here with a clear message if duplicates already exist. Find them with:
--   select public.normalize_name(full_name) as name, count(*) from public.profiles
--   where full_name is not null group by 1 having count(*) > 1;
do $$
begin
  if exists (
    select 1 from public.profiles where full_name is not null
    group by public.normalize_name(full_name) having count(*) > 1
  ) then
    raise exception 'Duplicate full names already exist in public.profiles. Rename or delete the extra accounts, then run this migration again.';
  end if;
end $$;

create unique index if not exists profiles_full_name_unique
  on public.profiles (public.normalize_name(full_name))
  where full_name is not null;

-- New sign-ups: a duplicate name makes the insert fail, so the sign-up is rejected.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(btrim(regexp_replace(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), '\s+', ' ', 'g')), ''));
  return new;
end $$;
