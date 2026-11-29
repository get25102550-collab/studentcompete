-- Allow a user's auth row to be deleted (account deletion).
-- These columns pointed at auth.users without an ON DELETE rule, which blocks
-- deleting any user who reviewed a submission, created a competition, decided
-- an application, created a team task or uploaded a workspace file. Keep the
-- shared records and clear the author instead.

alter table public.practical_submissions drop constraint if exists practical_submissions_reviewer_id_fkey,
  add constraint practical_submissions_reviewer_id_fkey foreign key (reviewer_id) references auth.users (id) on delete set null;

alter table public.competitions drop constraint if exists competitions_created_by_fkey,
  add constraint competitions_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;

alter table public.team_applications drop constraint if exists team_applications_decided_by_fkey,
  add constraint team_applications_decided_by_fkey foreign key (decided_by) references auth.users (id) on delete set null;

alter table public.team_tasks alter column created_by drop not null;
alter table public.team_tasks drop constraint if exists team_tasks_created_by_fkey,
  add constraint team_tasks_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;

alter table public.workspace_resources alter column uploaded_by drop not null;
alter table public.workspace_resources drop constraint if exists workspace_resources_uploaded_by_fkey,
  add constraint workspace_resources_uploaded_by_fkey foreign key (uploaded_by) references auth.users (id) on delete set null;
