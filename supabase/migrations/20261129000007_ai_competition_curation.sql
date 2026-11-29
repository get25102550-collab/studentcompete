-- AI-assisted competition curation. Everything the AI proposes waits for an
-- admin decision; nothing reaches students until an admin approves it.

-- Skill suggestions for a competition (used for readiness once approved).
-- Either points at an existing skill, or proposes a new skill for the catalog.
create table public.competition_skill_suggestions (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  skill_id smallint references public.skills (id) on delete cascade,
  -- new-skill proposal (when skill_id is null)
  new_domain_id smallint references public.skill_domains (id),
  new_name_th text check (char_length(new_name_th) between 2 and 120),
  new_name_en text check (char_length(new_name_en) between 2 and 120),
  new_description_th text check (char_length(new_description_th) <= 400),
  required_level smallint not null check (required_level between 1 and 4),
  reason text not null check (char_length(reason) <= 600),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  model text,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (skill_id is not null or (new_domain_id is not null and new_name_th is not null and new_name_en is not null))
);
create index competition_skill_suggestions_comp on public.competition_skill_suggestions (competition_id, status);

-- Competitions found by the AI on other websites, waiting for review.
create table public.competition_imports (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~* '^https?://'),
  source_kind text not null check (source_kind in ('url', 'search')),
  query text check (char_length(query) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'failed')),
  data jsonb not null default '{}'::jsonb,
  skill_suggestions jsonb not null default '[]'::jsonb,
  error text,
  model text,
  competition_id uuid references public.competitions (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index competition_imports_status on public.competition_imports (status, created_at desc);

alter table public.competition_skill_suggestions enable row level security;
alter table public.competition_imports enable row level security;

create policy "skill suggestions: admin" on public.competition_skill_suggestions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "imports: admin" on public.competition_imports for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Admins may add skills to the catalog (approved AI proposals).
create policy "skills: admin insert" on public.skills for insert to authenticated
  with check (public.is_admin());
