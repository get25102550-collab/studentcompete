-- Real names and stricter duplicate checks for profiles.full_name.
--
-- 1. public.is_real_full_name(): a first + last name in Thai only or English
--    only, no title (นาย, นางสาว, Mr ...), no placeholder words ("student",
--    "test", "ทดสอบ" ...). Same rules as src/lib/real-name.ts.
-- 2. A trigger refuses a NEW or CHANGED full_name that breaks the rules.
--    Existing rows are not touched: the app asks those people to fix their
--    name the next time they sign in.
-- 3. public.name_key(): the name without spaces, dots, dashes or invisible
--    characters, so "สมชาย ใจดี" and "สมชายใจดี" count as the same person.
--    A unique index on it is created only when no existing rows clash; the
--    report at the end lists any clashes. No data is changed or deleted.
--
-- Safe to run more than once.

create or replace function public.clean_name(n text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select nullif(btrim(regexp_replace(regexp_replace(coalesce(n, ''), '[​-‍⁠﻿]', '', 'g'), '\s+', ' ', 'g')), '');
$$;

create or replace function public.name_key(n text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select nullif(regexp_replace(lower(coalesce(public.clean_name(n), '')), '[[:space:].''-]', '', 'g'), '');
$$;

create or replace function public.is_real_full_name(raw text)
returns boolean language plpgsql immutable parallel safe set search_path = '' as $$
declare
  n text := public.clean_name(raw);
  parts text[];
  p text;
  letters text;
begin
  if n is null then return false; end if;
  parts := string_to_array(n, ' ');
  if array_length(parts, 1) < 2 then return false; end if;
  -- no title in front of the name
  if lower(parts[1]) = any (array['นาย','นาง','นางสาว','น.ส.','นส.','ด.ช.','ด.ญ.','เด็กชาย','เด็กหญิง','mr','mr.','mrs','mrs.','ms','ms.','miss','master'])
     or parts[1] ~ '^(นางสาว|เด็กชาย|เด็กหญิง)' then return false; end if;
  -- Thai letters only, or English letters only (with . ' - inside English names)
  if not (n ~ '^[ก-ฺเ-๎]+( [ก-ฺเ-๎]+)+$'
          or n ~ '^[A-Za-z][A-Za-z.''-]*( [A-Za-z][A-Za-z.''-]*)+$') then return false; end if;
  -- first and last name at least 2 letters; a middle initial such as "F." is fine
  if char_length(regexp_replace(parts[1], '[.''-]', '', 'g')) < 2
     or char_length(regexp_replace(parts[array_length(parts, 1)], '[.''-]', '', 'g')) < 2 then return false; end if;
  foreach p in array parts loop
    letters := lower(regexp_replace(p, '[.''-]', '', 'g'));
    if letters = any (array['student','students','compete','competition','studentcompete','test','tester','testing',
        'admin','administrator','user','username','example','demo','name','firstname','lastname','null','none',
        'ทดสอบ','นักเรียน','นักศึกษา','แอดมิน','ผู้ใช้','ชื่อ','นามสกุล','ไม่มี']) then return false; end if;
    if letters = '' then return false; end if;
    if char_length(letters) >= 2 and letters ~ '^(.)\1+$' then return false; end if;
  end loop;
  return true;
end $$;

-- Refuse new or changed names that are not real names. Unchanged old names
-- pass, so other profile updates of not-yet-fixed accounts keep working.
create or replace function public.profiles_check_real_name()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.full_name is not null
     and (tg_op = 'INSERT' or new.full_name is distinct from old.full_name)
     and not public.is_real_full_name(new.full_name) then
    raise exception 'profiles_full_name_real: full_name must be a real first and last name'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists profiles_check_real_name on public.profiles;
create trigger profiles_check_real_name before insert or update of full_name on public.profiles
  for each row execute function public.profiles_check_real_name();

-- Server-side duplicate check used by sign-up and profile forms (service role only).
create or replace function public.full_name_taken(p_name text, p_except uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where public.name_key(full_name) = public.name_key(p_name)
      and (p_except is null or id <> p_except));
$$;
revoke all on function public.full_name_taken(text, uuid) from public, anon, authenticated;
grant execute on function public.full_name_taken(text, uuid) to service_role;

-- Stricter unique index, only when existing rows do not clash.
do $$
begin
  if exists (
    select 1 from public.profiles where public.name_key(full_name) is not null
    group by public.name_key(full_name) having count(*) > 1
  ) then
    raise notice 'Some accounts share a name (ignoring spaces/dots). The stricter unique index was NOT created; see the report below. The older index profiles_full_name_unique still applies.';
  else
    create unique index if not exists profiles_full_name_key_unique
      on public.profiles (public.name_key(full_name))
      where public.name_key(full_name) is not null;
  end if;
end $$;

-- Report: accounts the app will ask to finish their details at next sign-in.
-- Nothing here is changed; it is only a list for you to look at.
select p.id, p.full_name, p.education_level, p.institution, p.academic_year,
       p.onboarding_completed_at is not null as finished_onboarding,
       case
         when dup.n > 1 then 'same name as another account'
         when p.full_name is null then 'no name'
         when not public.is_real_full_name(p.full_name) then 'not a real first + last name'
         when p.full_name_en is null or not public.is_real_full_name(p.full_name_en) then 'English name missing or not real'
         else 'missing education details'
       end as reason
from public.profiles p
left join lateral (
  select count(*) as n from public.profiles q where public.name_key(q.full_name) = public.name_key(p.full_name)
) dup on true
where p.full_name is null
   or not public.is_real_full_name(p.full_name)
   or dup.n > 1
   or p.full_name_en is null or not public.is_real_full_name(p.full_name_en)
   or p.education_level is null or p.institution is null or p.academic_year is null
order by reason, p.full_name;
