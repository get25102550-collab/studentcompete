-- Private storage buckets with size and MIME limits enforced by Supabase Storage.
-- Object paths: <owner-or-team-id>/<random-name>.<ext>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('portfolio', 'portfolio', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('workspace', 'workspace', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
     'text/plain', 'text/csv', 'application/zip',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
     'application/vnd.openxmlformats-officedocument.presentationml.presentation',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- avatars: owner writes; any signed-in user who may see the profile can read
create policy "avatars: owner write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: read visible profiles" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.can_view_profile(((storage.foldername(name))[1])::uuid));

-- portfolio: owner only (public items are served through short-lived signed URLs
-- created by the server after checking the item is public)
create policy "portfolio: owner all" on storage.objects for all to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'portfolio' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- workspace: team members only
create or replace function public.storage_team_member(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare tid uuid;
begin
  begin
    tid := ((storage.foldername(p_name))[1])::uuid;
  exception when others then
    return false;
  end;
  return exists (select 1 from public.team_members where team_id = tid and user_id = auth.uid());
end $$;

create policy "workspace: members read" on storage.objects for select to authenticated
  using (bucket_id = 'workspace' and public.storage_team_member(name));
create policy "workspace: members upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'workspace' and public.storage_team_member(name));
create policy "workspace: members delete" on storage.objects for delete to authenticated
  using (bucket_id = 'workspace' and public.storage_team_member(name));
