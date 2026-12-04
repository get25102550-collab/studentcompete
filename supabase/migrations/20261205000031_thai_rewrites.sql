-- AI rewrites of existing Thai wording (questions, competition and camp text).
-- Additive only: one new table. Nothing existing is changed by this migration.
--
-- Every item the AI looks at gets one row, so a later run skips it.
--   questions:          the rewrite is a new question version (old version kept);
--                       new_version_id points to it, old/new text stay null.
--   competitions/camps: old_text is the wording before, new_text the proposal.
--                       Applying writes new_text to the listing; undo writes old_text back.
create table if not exists public.thai_rewrites (
  id uuid primary key default gen_random_uuid(),
  target_table text not null check (target_table in ('question_versions', 'competitions', 'camps')),
  target_id uuid not null,
  field text not null check (field in ('question', 'description', 'eligibility_note')),
  old_text text,
  new_text text,
  new_version_id uuid references public.question_versions (id) on delete set null,
  -- pending: waiting for an admin · unchanged: AI found nothing to fix
  -- applied / rejected / undone: admin decisions · failed: the AI answer did not pass the checks
  status text not null default 'pending'
    check (status in ('pending', 'unchanged', 'applied', 'rejected', 'undone', 'failed')),
  note text check (note is null or char_length(note) <= 1000),
  model text,
  created_by uuid references auth.users (id) on delete set null,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (target_table, target_id, field)
);
create index if not exists thai_rewrites_status on public.thai_rewrites (status, created_at desc);

alter table public.thai_rewrites enable row level security;

drop policy if exists "thai rewrites: admin" on public.thai_rewrites;
create policy "thai rewrites: admin" on public.thai_rewrites for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
