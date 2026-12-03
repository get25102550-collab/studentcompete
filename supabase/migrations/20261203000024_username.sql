-- Username (nickname) that a student can show to others instead of their real name.
--
-- profiles.username       the nickname, unique ignoring case (3-30 Thai/English letters, digits, _ . -)
-- profiles.show_username  when true, other students see the username everywhere instead of the real name
--
-- The views other students read (profile_cards, public_portfolios) keep their
-- column names, but their full_name column now holds the name to show
-- (public.display_name), so the real name never leaves the database for people
-- who chose a username. Team notifications use the same name.

alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists show_username boolean not null default false;

alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check
  check (username is null or (char_length(username) between 3 and 30 and username ~ '^[A-Za-z0-9ก-๙_.-]+$'));

alter table public.profiles drop constraint if exists profiles_show_username_check;
alter table public.profiles add constraint profiles_show_username_check
  check (not show_username or username is not null);

create unique index if not exists profiles_username_unique on public.profiles (lower(username)) where username is not null;

-- The name other people should see for a profile.
create or replace function public.display_name(p_full_name text, p_username text, p_show_username boolean)
returns text language sql immutable parallel safe set search_path = '' as $$
  select case when coalesce(p_show_username, false) and p_username is not null then p_username else p_full_name end;
$$;

-- Same columns as before, so create or replace keeps grants and dependants.
create or replace view public.profile_cards as
select p.id, public.display_name(p.full_name, p.username, p.show_username) as full_name,
       p.education_level, p.institution, p.faculty, p.academic_year,
       p.avatar_path, p.interests, p.skills_to_develop, p.competition_categories,
       p.experience_level, p.team_preference, p.is_discoverable
from public.profiles p
where public.can_view_profile(p.id);

create or replace view public.public_portfolios as
select p.id, p.public_handle, public.display_name(p.full_name, p.username, p.show_username) as full_name,
       p.education_level, p.institution, p.faculty, p.academic_year, p.bio, p.show_skills_public,
       case when p.show_username and p.username is not null then null else p.full_name_en end as full_name_en
from public.profiles p
where p.portfolio_public and p.public_handle is not null;

-- Team notifications name the student the same way.
create or replace function public.on_application_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.teams; who text;
begin
  select * into t from public.teams where id = new.team_id;
  if tg_op = 'INSERT' then
    select coalesce(public.display_name(full_name, username, show_username), 'นักเรียน') into who from public.profiles where id = new.user_id;
    perform public.notify(t.owner_id, 'team_application', who || ' ขอเข้าร่วมทีม ' || t.name, new.message, '/teams/' || t.id || '/manage');
  elsif new.status <> old.status and new.status in ('accepted', 'declined') then
    perform public.notify(new.user_id, 'application_' || new.status,
      case when new.status = 'accepted' then 'คุณได้รับการตอบรับเข้าทีม ' else 'คำขอเข้าร่วมทีมไม่ได้รับการตอบรับ: ' end || t.name,
      null, case when new.status = 'accepted' then '/teams/' || t.id || '/workspace' else '/teams/invitations' end);
  end if;
  return new;
end $$;

create or replace function public.on_invitation_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.teams; who text;
begin
  select * into t from public.teams where id = new.team_id;
  if tg_op = 'INSERT' then
    perform public.notify(new.invitee_id, 'team_invitation', 'คุณได้รับคำเชิญเข้าร่วมทีม ' || t.name, new.message, '/teams/invitations');
  elsif new.status <> old.status and new.status in ('accepted', 'declined') then
    select coalesce(public.display_name(full_name, username, show_username), 'นักเรียน') into who from public.profiles where id = new.invitee_id;
    perform public.notify(new.inviter_id, 'invitation_' || new.status,
      who || case when new.status = 'accepted' then ' ตอบรับคำเชิญเข้าทีม ' else ' ปฏิเสธคำเชิญเข้าทีม ' end || t.name,
      null, '/teams/' || t.id || '/manage');
  end if;
  return new;
end $$;
