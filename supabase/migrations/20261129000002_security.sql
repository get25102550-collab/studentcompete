-- Row Level Security, access helpers, workflow functions and notification triggers.

-- ---------------------------------------------------------------------------
-- Access helpers (security definer so policies don't recurse)
-- ---------------------------------------------------------------------------
create or replace function public.is_team_member(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = auth.uid());
$$;

create or replace function public.is_team_owner(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = p_team and owner_id = auth.uid());
$$;

-- Who may see another student's profile card (name, school, interests).
create or replace function public.can_view_profile(p_target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    p_target = auth.uid()
    or exists (select 1 from public.profiles where id = p_target and is_discoverable)
    -- shares a team
    or exists (
      select 1 from public.team_members a join public.team_members b on a.team_id = b.team_id
      where a.user_id = auth.uid() and b.user_id = p_target)
    -- applied to / was invited to a team I own, or I applied to / was invited by them
    or exists (
      select 1 from public.team_applications ap join public.teams t on t.id = ap.team_id
      where (ap.user_id = p_target and t.owner_id = auth.uid())
         or (ap.user_id = auth.uid() and t.owner_id = p_target))
    or exists (
      select 1 from public.team_invitations i
      where (i.invitee_id = p_target and i.inviter_id = auth.uid())
         or (i.invitee_id = auth.uid() and i.inviter_id = p_target))
    -- member of a team that is publicly recruiting
    or exists (
      select 1 from public.team_members m join public.teams t on t.id = m.team_id
      where m.user_id = p_target and t.is_recruiting)
  );
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.app_admins enable row level security;
alter table public.skill_domains enable row level security;
alter table public.skills enable row level security;
alter table public.rubric_versions enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_results enable row level security;
alter table public.user_skills enable row level security;
alter table public.practical_submissions enable row level security;
alter table public.learning_resources enable row level security;
alter table public.learning_paths enable row level security;
alter table public.learning_path_steps enable row level security;
alter table public.competitions enable row level security;
alter table public.competition_requirements enable row level security;
alter table public.competition_bookmarks enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_positions enable row level security;
alter table public.team_applications enable row level security;
alter table public.team_invitations enable row level security;
alter table public.team_workspaces enable row level security;
alter table public.team_milestones enable row level security;
alter table public.team_tasks enable row level security;
alter table public.workspace_resources enable row level security;
alter table public.team_posts enable row level security;
alter table public.projects enable row level security;
alter table public.competition_entries enable row level security;
alter table public.achievements enable row level security;
alter table public.certificates enable row level security;
alter table public.skill_evidence enable row level security;
alter table public.notifications enable row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_insights enable row level security;
alter table public.profile_embeddings enable row level security;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create policy "profiles: read own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "admins: read own row" on public.app_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- Limited profile card for other students (security definer view on purpose:
-- it exposes only non-sensitive columns and filters with can_view_profile).
create view public.profile_cards as
select p.id, p.full_name, p.education_level, p.institution, p.faculty, p.academic_year,
       p.avatar_path, p.interests, p.skills_to_develop, p.competition_categories,
       p.experience_level, p.team_preference, p.is_discoverable
from public.profiles p
where public.can_view_profile(p.id);
revoke all on public.profile_cards from anon;
grant select on public.profile_cards to authenticated;

-- Latest assessed levels of discoverable students (for teammate matching)
create view public.directory_skill_levels as
select distinct on (r.user_id, r.skill_id) r.user_id, r.skill_id, r.level, r.status, r.created_at
from public.assessment_results r
join public.profiles p on p.id = r.user_id
where (p.is_discoverable or r.user_id = auth.uid()) and auth.uid() is not null
order by r.user_id, r.skill_id, r.created_at desc;
revoke all on public.directory_skill_levels from anon;
grant select on public.directory_skill_levels to authenticated;

-- Public portfolio views (anyone with the link, only when the owner opted in)
create view public.public_portfolios as
select p.id, p.public_handle, p.full_name, p.education_level, p.institution, p.faculty,
       p.academic_year, p.bio, p.show_skills_public
from public.profiles p
where p.portfolio_public and p.public_handle is not null;
grant select on public.public_portfolios to anon, authenticated;

create view public.public_skill_levels as
select distinct on (r.user_id, r.skill_id) r.user_id, r.skill_id, r.level, r.status, r.method, r.created_at
from public.assessment_results r
join public.profiles p on p.id = r.user_id
where p.portfolio_public and p.show_skills_public
order by r.user_id, r.skill_id, r.created_at desc;
grant select on public.public_skill_levels to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reference data (read-only for students)
-- ---------------------------------------------------------------------------
create policy "domains: read" on public.skill_domains for select to anon, authenticated using (true);
create policy "skills: read" on public.skills for select to anon, authenticated using (true);
create policy "rubrics: read" on public.rubric_versions for select to authenticated using (true);
create policy "assessments: read published" on public.assessments for select to authenticated
  using (is_published or public.is_admin());
create policy "resources: read" on public.learning_resources for select to authenticated using (true);

-- Questions: students may read prompts and options, never answers.
revoke all on public.assessment_questions from anon, authenticated;
grant select (id, assessment_id, kind, prompt, code, options, sort) on public.assessment_questions to authenticated;
create policy "questions: read" on public.assessment_questions for select to authenticated
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.is_published));

-- Attempts/results: read own. Writes happen only on the server with the
-- service role after the session has been verified (scores can't be forged).
create policy "attempts: read own" on public.assessment_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "results: read own" on public.assessment_results for select to authenticated
  using (user_id = (select auth.uid()));

create policy "user_skills: own" on public.user_skills for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "submissions: read own or admin" on public.practical_submissions for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "submissions: create own" on public.practical_submissions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'submitted'
              and reviewer_id is null and reviewed_level is null and reviewed_at is null);

-- ---------------------------------------------------------------------------
-- Learning paths
-- ---------------------------------------------------------------------------
create policy "paths: own" on public.learning_paths for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "path steps: own" on public.learning_path_steps for all to authenticated
  using (exists (select 1 from public.learning_paths lp where lp.id = path_id and lp.user_id = (select auth.uid())))
  with check (exists (select 1 from public.learning_paths lp where lp.id = path_id and lp.user_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- Competitions
-- ---------------------------------------------------------------------------
create policy "competitions: read published" on public.competitions for select to anon, authenticated
  using (is_published or public.is_admin());
create policy "competitions: admin insert" on public.competitions for insert to authenticated
  with check (public.is_admin());
create policy "competitions: admin update" on public.competitions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "competitions: admin delete" on public.competitions for delete to authenticated
  using (public.is_admin());

create policy "requirements: read" on public.competition_requirements for select to anon, authenticated
  using (exists (select 1 from public.competitions c where c.id = competition_id and (c.is_published or public.is_admin())));
create policy "requirements: admin write" on public.competition_requirements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "bookmarks: own" on public.competition_bookmarks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Teams
-- ---------------------------------------------------------------------------
create policy "teams: read" on public.teams for select to authenticated using (true);
create policy "teams: create as owner" on public.teams for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "teams: owner update" on public.teams for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "teams: owner delete" on public.teams for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "members: read" on public.team_members for select to authenticated using (true);
create policy "members: owner updates titles" on public.team_members for update to authenticated
  using (public.is_team_owner(team_id)) with check (public.is_team_owner(team_id));
-- inserts/deletes only through the workflow functions below

create policy "positions: read" on public.team_positions for select to authenticated using (true);
create policy "positions: owner write" on public.team_positions for all to authenticated
  using (public.is_team_owner(team_id)) with check (public.is_team_owner(team_id));

create policy "applications: read own or owner" on public.team_applications for select to authenticated
  using (user_id = (select auth.uid()) or public.is_team_owner(team_id));
create policy "applications: apply" on public.team_applications for insert to authenticated
  with check (
    user_id = (select auth.uid()) and status = 'pending' and decided_by is null
    and not public.is_team_member(team_id)
    and exists (select 1 from public.teams t where t.id = team_id and t.is_recruiting)
  );

create policy "invitations: read invitee or owner" on public.team_invitations for select to authenticated
  using (invitee_id = (select auth.uid()) or public.is_team_owner(team_id));
create policy "invitations: owner invites" on public.team_invitations for insert to authenticated
  with check (
    inviter_id = (select auth.uid()) and status = 'pending' and public.is_team_owner(team_id)
    and invitee_id <> (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = invitee_id and p.is_discoverable)
  );

-- Workspace: members only
create policy "workspace: members" on public.team_workspaces for all to authenticated
  using (public.is_team_member(team_id)) with check (public.is_team_member(team_id));
create policy "milestones: members" on public.team_milestones for all to authenticated
  using (public.is_team_member(team_id)) with check (public.is_team_member(team_id));
create policy "tasks: members read" on public.team_tasks for select to authenticated
  using (public.is_team_member(team_id));
create policy "tasks: members create" on public.team_tasks for insert to authenticated
  with check (public.is_team_member(team_id) and created_by = (select auth.uid()));
create policy "tasks: members update" on public.team_tasks for update to authenticated
  using (public.is_team_member(team_id)) with check (public.is_team_member(team_id));
create policy "tasks: creator or owner delete" on public.team_tasks for delete to authenticated
  using (public.is_team_member(team_id) and (created_by = (select auth.uid()) or public.is_team_owner(team_id)));
create policy "resources: members read" on public.workspace_resources for select to authenticated
  using (public.is_team_member(team_id));
create policy "resources: members add" on public.workspace_resources for insert to authenticated
  with check (public.is_team_member(team_id) and uploaded_by = (select auth.uid()));
create policy "resources: uploader or owner delete" on public.workspace_resources for delete to authenticated
  using (public.is_team_member(team_id) and (uploaded_by = (select auth.uid()) or public.is_team_owner(team_id)));
create policy "posts: members read" on public.team_posts for select to authenticated
  using (public.is_team_member(team_id));
create policy "posts: members write" on public.team_posts for insert to authenticated
  with check (public.is_team_member(team_id) and author_id = (select auth.uid()));
create policy "posts: author delete" on public.team_posts for delete to authenticated
  using (author_id = (select auth.uid()));

-- A task can only be assigned to a member of the same team.
create or replace function public.check_task_assignee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.team_members where team_id = new.team_id and user_id = new.assignee_id) then
    raise exception 'Assignee must be a member of this team';
  end if;
  if tg_op = 'UPDATE' and new.team_id <> old.team_id then
    raise exception 'Tasks cannot move between teams';
  end if;
  return new;
end $$;
create trigger team_tasks_assignee before insert or update on public.team_tasks
  for each row execute function public.check_task_assignee();

-- Team owner becomes a member automatically; workspace row is created.
create or replace function public.handle_new_team()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.team_members (team_id, user_id, role, position_title)
  values (new.id, new.owner_id, 'owner', 'Team lead');
  insert into public.team_workspaces (team_id) values (new.id);
  return new;
end $$;
create trigger on_team_created after insert on public.teams
  for each row execute function public.handle_new_team();

-- ---------------------------------------------------------------------------
-- Team workflow functions
-- ---------------------------------------------------------------------------
create or replace function public.decide_application(p_application uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.team_applications;
  t public.teams;
  n int;
  pos_title text;
begin
  select * into a from public.team_applications where id = p_application for update;
  if not found then raise exception 'Application not found'; end if;
  select * into t from public.teams where id = a.team_id;
  if t.owner_id <> auth.uid() then raise exception 'Only the team owner can decide applications'; end if;
  if a.status <> 'pending' then raise exception 'This application has already been decided'; end if;

  if p_accept then
    select count(*) into n from public.team_members where team_id = t.id;
    if n >= t.capacity then raise exception 'Team is full'; end if;
    select title into pos_title from public.team_positions where id = a.position_id;
    insert into public.team_members (team_id, user_id, role, position_title)
    values (t.id, a.user_id, 'member', pos_title)
    on conflict do nothing;
    if a.position_id is not null then
      update public.team_positions set is_open = false where id = a.position_id;
    end if;
  end if;

  update public.team_applications
     set status = case when p_accept then 'accepted' else 'declined' end::public.request_status,
         decided_by = auth.uid(), decided_at = now()
   where id = a.id;
end $$;

create or replace function public.withdraw_application(p_application uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.team_applications set status = 'withdrawn', decided_at = now()
   where id = p_application and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'No pending application to withdraw'; end if;
end $$;

create or replace function public.respond_invitation(p_invitation uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  i public.team_invitations;
  t public.teams;
  n int;
  pos_title text;
begin
  select * into i from public.team_invitations where id = p_invitation for update;
  if not found or i.invitee_id <> auth.uid() then raise exception 'Invitation not found'; end if;
  if i.status <> 'pending' then raise exception 'This invitation has already been answered'; end if;
  select * into t from public.teams where id = i.team_id;

  if p_accept then
    select count(*) into n from public.team_members where team_id = t.id;
    if n >= t.capacity then raise exception 'Team is full'; end if;
    select title into pos_title from public.team_positions where id = i.position_id;
    insert into public.team_members (team_id, user_id, role, position_title)
    values (t.id, auth.uid(), 'member', pos_title)
    on conflict do nothing;
    if i.position_id is not null then
      update public.team_positions set is_open = false where id = i.position_id;
    end if;
  end if;

  update public.team_invitations
     set status = case when p_accept then 'accepted' else 'declined' end::public.request_status,
         responded_at = now()
   where id = i.id;
end $$;

create or replace function public.cancel_invitation(p_invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.team_invitations i set status = 'withdrawn', responded_at = now()
   where i.id = p_invitation and i.status = 'pending'
     and exists (select 1 from public.teams t where t.id = i.team_id and t.owner_id = auth.uid());
  if not found then raise exception 'No pending invitation to cancel'; end if;
end $$;

create or replace function public.leave_team(p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.teams where id = p_team and owner_id = auth.uid()) then
    raise exception 'The owner cannot leave the team. Delete the team instead.';
  end if;
  delete from public.team_members where team_id = p_team and user_id = auth.uid();
  if not found then raise exception 'You are not a member of this team'; end if;
  update public.team_tasks set assignee_id = null where team_id = p_team and assignee_id = auth.uid();
end $$;

create or replace function public.remove_member(p_team uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.teams where id = p_team and owner_id = auth.uid()) then
    raise exception 'Only the team owner can remove members';
  end if;
  if p_user = auth.uid() then raise exception 'The owner cannot remove themselves'; end if;
  delete from public.team_members where team_id = p_team and user_id = p_user;
  if not found then raise exception 'Member not found'; end if;
  update public.team_tasks set assignee_id = null where team_id = p_team and assignee_id = p_user;
end $$;

revoke execute on function public.decide_application, public.withdraw_application, public.respond_invitation,
  public.cancel_invitation, public.leave_team, public.remove_member from anon, public;
grant execute on function public.decide_application, public.withdraw_application, public.respond_invitation,
  public.cancel_invitation, public.leave_team, public.remove_member to authenticated;

-- ---------------------------------------------------------------------------
-- Portfolio (own CRUD; public read only when item and portfolio are public)
-- ---------------------------------------------------------------------------
create or replace function public.portfolio_is_public(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and portfolio_public and public_handle is not null);
$$;

do $$
declare tbl text;
begin
  foreach tbl in array array['projects', 'competition_entries', 'achievements', 'certificates', 'skill_evidence'] loop
    execute format('create policy "%1$s: own" on public.%1$I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', tbl);
    execute format('create policy "%1$s: public read" on public.%1$I for select to anon, authenticated
      using (is_public and public.portfolio_is_public(user_id))', tbl);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Notifications & AI
-- ---------------------------------------------------------------------------
create policy "notifications: read own" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "notifications: mark read own" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications: delete own" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "ai_usage: own" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));
create policy "ai_usage: log own" on public.ai_usage for insert to authenticated with check (user_id = (select auth.uid()));
create policy "ai_insights: own" on public.ai_insights for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "profile_embeddings: own" on public.profile_embeddings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, link) values (p_user, p_kind, p_title, p_body, p_link);
$$;
revoke execute on function public.notify from anon, authenticated, public;

create or replace function public.on_application_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.teams; who text;
begin
  select * into t from public.teams where id = new.team_id;
  if tg_op = 'INSERT' then
    select coalesce(full_name, 'นักเรียน') into who from public.profiles where id = new.user_id;
    perform public.notify(t.owner_id, 'team_application', who || ' ขอเข้าร่วมทีม ' || t.name, new.message, '/teams/' || t.id || '/manage');
  elsif new.status <> old.status and new.status in ('accepted', 'declined') then
    perform public.notify(new.user_id, 'application_' || new.status,
      case when new.status = 'accepted' then 'คุณได้รับการตอบรับเข้าทีม ' else 'คำขอเข้าร่วมทีมไม่ได้รับการตอบรับ: ' end || t.name,
      null, case when new.status = 'accepted' then '/teams/' || t.id || '/workspace' else '/teams/invitations' end);
  end if;
  return new;
end $$;
create trigger team_applications_notify after insert or update on public.team_applications
  for each row execute function public.on_application_change();

create or replace function public.on_invitation_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.teams; who text;
begin
  select * into t from public.teams where id = new.team_id;
  if tg_op = 'INSERT' then
    perform public.notify(new.invitee_id, 'team_invitation', 'คุณได้รับคำเชิญเข้าร่วมทีม ' || t.name, new.message, '/teams/invitations');
  elsif new.status <> old.status and new.status in ('accepted', 'declined') then
    select coalesce(full_name, 'นักเรียน') into who from public.profiles where id = new.invitee_id;
    perform public.notify(new.inviter_id, 'invitation_' || new.status,
      who || case when new.status = 'accepted' then ' ตอบรับคำเชิญเข้าทีม ' else ' ปฏิเสธคำเชิญเข้าทีม ' end || t.name,
      null, '/teams/' || t.id || '/manage');
  end if;
  return new;
end $$;
create trigger team_invitations_notify after insert or update on public.team_invitations
  for each row execute function public.on_invitation_change();

create or replace function public.on_task_assigned()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.teams;
begin
  if new.assignee_id is not null and new.assignee_id <> auth.uid()
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    select * into t from public.teams where id = new.team_id;
    perform public.notify(new.assignee_id, 'task_assigned', 'งานใหม่ในทีม ' || t.name || ': ' || new.title, null, '/teams/' || t.id || '/workspace');
  end if;
  return new;
end $$;
create trigger team_tasks_notify after insert or update on public.team_tasks
  for each row execute function public.on_task_assigned();

-- ---------------------------------------------------------------------------
-- Semantic search (pgvector)
-- ---------------------------------------------------------------------------
create or replace function public.match_competitions(p_embedding extensions.vector(768), p_count int default 12)
returns table (id uuid, similarity float)
language sql stable security invoker set search_path = '' as $$
  select c.id, 1 - (c.embedding operator(extensions.<=>) p_embedding) as similarity
  from public.competitions c
  where c.is_published and c.embedding is not null
  order by c.embedding operator(extensions.<=>) p_embedding
  limit least(greatest(p_count, 1), 50);
$$;

create or replace function public.match_resources(p_embedding extensions.vector(768), p_count int default 8)
returns table (id int, similarity float)
language sql stable security invoker set search_path = '' as $$
  select r.id, 1 - (r.embedding operator(extensions.<=>) p_embedding) as similarity
  from public.learning_resources r
  where r.embedding is not null
  order by r.embedding operator(extensions.<=>) p_embedding
  limit least(greatest(p_count, 1), 50);
$$;
revoke execute on function public.match_competitions, public.match_resources from anon, public;
grant execute on function public.match_competitions, public.match_resources to authenticated;
