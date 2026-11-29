-- Fix: team owners got "permission denied" when inviting a student.
-- The insert policy checked the invitee's profile with a plain subquery, but
-- RLS on profiles only lets a user read their own row, so the check never
-- passed. Use a narrow security definer helper that answers only "is this
-- user discoverable?" and exposes nothing else.

create or replace function public.is_discoverable_user(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and is_discoverable);
$$;
revoke all on function public.is_discoverable_user(uuid) from public, anon;
grant execute on function public.is_discoverable_user(uuid) to authenticated;

drop policy if exists "invitations: owner invites" on public.team_invitations;
create policy "invitations: owner invites" on public.team_invitations for insert to authenticated
  with check (
    inviter_id = (select auth.uid()) and status = 'pending' and public.is_team_owner(team_id)
    and invitee_id <> (select auth.uid())
    and public.is_discoverable_user(invitee_id)
  );
