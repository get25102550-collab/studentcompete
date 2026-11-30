-- English name on every profile, and the portfolio link name (public_handle)
-- generated from it so students never have to invent a unique one.
-- "Varongwet Thongjamroon" -> varongwet-t, then varongwet-th, varongwet-tho, ...
-- and finally varongwet-t2, varongwet-t3, ... if all of those are taken.
-- Safe to run more than once.

alter table public.profiles add column if not exists full_name_en text;
alter table public.profiles drop constraint if exists profiles_full_name_en_check;
alter table public.profiles add constraint profiles_full_name_en_check
  check (full_name_en is null or (char_length(full_name_en) between 2 and 120 and full_name_en ~ '^[A-Za-z][A-Za-z .''-]*$'));

create or replace function public.pick_public_handle(p_name text, p_user uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  words text[];
  first_part text;
  rest text;
  base text;
  cand text;
  i int;
begin
  words := array_remove(regexp_split_to_array(lower(regexp_replace(coalesce(p_name, ''), '[^A-Za-z ]', '', 'g')), '\s+'), '');
  if coalesce(array_length(words, 1), 0) = 0 then return null; end if;
  first_part := left(words[1], 24);
  rest := left(array_to_string(words[2:], ''), 6);
  -- first name + more and more of the last name
  for i in 1..greatest(char_length(rest), 1) loop
    cand := case when rest = '' then first_part else first_part || '-' || left(rest, i) end;
    if char_length(cand) < 3 then cand := rpad(cand, 3, '0'); end if;
    if not exists (select 1 from public.profiles where public_handle = cand and id <> p_user) then return cand; end if;
  end loop;
  -- then numbers
  base := case when rest = '' then first_part else first_part || '-' || left(rest, 1) end;
  for i in 2..9999 loop
    cand := base || i::text;
    if not exists (select 1 from public.profiles where public_handle = cand and id <> p_user) then return cand; end if;
  end loop;
  return null;
end $$;
revoke all on function public.pick_public_handle(text, uuid) from public, anon, authenticated;

-- Fill the link name whenever a profile has an English name but no link name yet.
-- An existing link name is never changed, so links already shared keep working.
create or replace function public.profiles_auto_handle()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.public_handle is null and new.full_name_en is not null then
    new.public_handle := public.pick_public_handle(new.full_name_en, new.id);
  end if;
  return new;
end $$;
drop trigger if exists profiles_auto_handle on public.profiles;
create trigger profiles_auto_handle before insert or update of full_name_en, public_handle on public.profiles
  for each row execute function public.profiles_auto_handle();

-- New sign-ups also store the English name typed on the sign-up form.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  en text := nullif(btrim(regexp_replace(left(coalesce(new.raw_user_meta_data ->> 'full_name_en', ''), 120), '\s+', ' ', 'g')), '');
begin
  if en is not null and (char_length(en) < 2 or en !~ '^[A-Za-z][A-Za-z .''-]*$') then en := null; end if;
  insert into public.profiles (id, full_name, full_name_en)
  values (new.id, nullif(btrim(regexp_replace(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), '\s+', ' ', 'g')), ''), en);
  return new;
end $$;

-- Show the English name on public portfolios (new column goes last).
create or replace view public.public_portfolios as
select p.id, p.public_handle, p.full_name, p.education_level, p.institution, p.faculty,
       p.academic_year, p.bio, p.show_skills_public, p.full_name_en
from public.profiles p
where p.portfolio_public and p.public_handle is not null;
grant select on public.public_portfolios to anon, authenticated;
