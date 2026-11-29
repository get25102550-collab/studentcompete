-- AI-proposed entries for the pick lists (careers, skills to develop,
-- competition categories) and the skill catalog used for readiness.
-- Every entry starts as "pending" and only appears to students after an
-- admin approves it. The AI's duplicate check is stored with each entry.

create table public.option_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('career', 'skill_goal', 'comp_category', 'skill')),
  value text not null check (char_length(value) between 1 and 120),
  label_en text check (char_length(label_en) <= 120),
  description text check (char_length(description) <= 400),
  domain_id smallint references public.skill_domains (id),
  reason text check (char_length(reason) <= 600),
  -- closest existing entry found by the duplicate check, and how close (0–1)
  similar_to text,
  similarity real,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  skill_id smallint references public.skills (id) on delete set null,
  model text,
  created_by uuid references auth.users (id) on delete set null,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind <> 'skill' or domain_id is not null)
);

-- The same entry cannot be pending or approved twice in one list.
create unique index option_entries_unique_live on public.option_entries (kind, public.normalize_name(value))
  where status in ('pending', 'approved');
create index option_entries_kind_status on public.option_entries (kind, status);

alter table public.option_entries enable row level security;
create policy "option entries: read approved" on public.option_entries for select to anon, authenticated
  using (status = 'approved');
create policy "option entries: admin" on public.option_entries for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Duplicate check for new skills the AI proposes while analysing a competition.
alter table public.competition_skill_suggestions
  add column if not exists similar_to text,
  add column if not exists similarity real;
