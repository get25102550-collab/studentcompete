-- StudentCompete core schema
-- Every private table has RLS enabled. Identity always comes from auth.uid(),
-- never from a client-supplied id.

create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.education_level as enum ('high_school', 'university');
create type public.team_preference as enum ('individual', 'team', 'either');
create type public.experience_level as enum ('none', 'some', 'experienced');
create type public.assessment_kind as enum ('knowledge', 'application', 'practical');
create type public.question_kind as enum ('knowledge', 'application');
create type public.result_status as enum ('assessed', 'insufficient_evidence');
create type public.result_method as enum ('test', 'practical_review');
create type public.evidence_kind as enum ('project', 'certificate', 'competition', 'practical_task', 'other');
create type public.competition_format as enum ('individual', 'team', 'either');
create type public.location_type as enum ('online', 'onsite', 'hybrid');
create type public.team_role as enum ('owner', 'member');
create type public.request_status as enum ('pending', 'accepted', 'declined', 'withdrawn');
create type public.task_status as enum ('todo', 'in_progress', 'done');
create type public.submission_status as enum ('submitted', 'reviewed', 'returned');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) between 1 and 120),
  education_level public.education_level,
  institution text check (char_length(institution) <= 160),
  faculty text check (char_length(faculty) <= 160),
  academic_year smallint check (academic_year between 1 and 8),
  bio text check (char_length(bio) <= 600),
  avatar_path text,
  -- Step 2: interests & goals
  interests text[] not null default '{}',
  skills_to_develop text[] not null default '{}',
  learning_goals text check (char_length(learning_goals) <= 600),
  career_interests text[] not null default '{}',
  -- Step 3: competition preferences
  competition_categories text[] not null default '{}',
  competition_formats public.location_type[] not null default '{}',
  team_preference public.team_preference,
  experience_level public.experience_level,
  -- Onboarding progress
  onboarding_step smallint not null default 1 check (onboarding_step between 1 and 4),
  onboarding_completed_at timestamptz,
  -- Privacy (everything off by default)
  is_discoverable boolean not null default false,
  portfolio_public boolean not null default false,
  show_skills_public boolean not null default false,
  public_handle text unique check (public_handle ~ '^[a-z0-9][a-z0-9-]{2,30}$'),
  locale text not null default 'th' check (locale in ('th', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row automatically for every new auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Platform administrators (competition curation, practical-task review).
-- Rows can only be added with the service role / SQL editor.
create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Competency framework
-- ---------------------------------------------------------------------------
create table public.skill_domains (
  id smallint primary key,
  code text not null unique,
  name_th text not null,
  name_en text not null,
  icon text not null default 'circle',
  sort smallint not null default 0
);

create table public.skills (
  id smallint primary key,
  domain_id smallint not null references public.skill_domains (id),
  code text not null unique,
  name_th text not null,
  name_en text not null,
  description_th text,
  -- how this skill can be assessed: e.g. {test,practical,evidence}
  methods text[] not null default '{test,evidence}',
  sort smallint not null default 0
);

-- Rubric versions are append-only. Results keep a reference to the version
-- they were scored against, so history survives rubric changes.
create table public.rubric_versions (
  id serial primary key,
  skill_id smallint not null references public.skills (id),
  version text not null,
  -- {"1": {"can_do": "...", "evidence": "..."}, "2": ..., "3": ..., "4": ...}
  descriptors jsonb not null,
  -- scoring thresholds used by the deterministic scorer
  scoring jsonb not null default '{"knowledge_basic":50,"knowledge_intermediate":70,"application_intermediate":70}',
  effective_from timestamptz not null default now(),
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  unique (skill_id, version)
);
create unique index rubric_one_current on public.rubric_versions (skill_id) where is_current;

create or replace function public.prevent_rubric_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- descriptors/scoring of a published version are immutable; only is_current may change
  if new.descriptors is distinct from old.descriptors
     or new.scoring is distinct from old.scoring
     or new.version is distinct from old.version
     or new.skill_id is distinct from old.skill_id then
    raise exception 'Rubric versions are immutable. Create a new version instead.';
  end if;
  return new;
end $$;
create trigger rubric_versions_immutable before update on public.rubric_versions
  for each row execute function public.prevent_rubric_edit();

create table public.assessments (
  id serial primary key,
  skill_id smallint not null references public.skills (id),
  kind public.assessment_kind not null,
  title text not null,
  description text,
  -- null = suitable for both levels
  education_level public.education_level,
  time_limit_minutes smallint,
  -- for practical tasks: the brief shown to the student
  task_brief text,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.assessment_questions (
  id serial primary key,
  assessment_id int not null references public.assessments (id) on delete cascade,
  kind public.question_kind not null,
  prompt text not null,
  code text,
  options jsonb not null, -- [{"id":"a","text":"..."}]
  correct_option text not null,
  explanation text,
  sort smallint not null default 0
);
create index on public.assessment_questions (assessment_id);

-- Attempts and results are written only by the server (service role) after the
-- server has verified the session. Students can read their own rows.
create table public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  assessment_id int not null references public.assessments (id),
  rubric_version_id int not null references public.rubric_versions (id),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  answers jsonb,
  knowledge_correct smallint,
  knowledge_total smallint,
  application_correct smallint,
  application_total smallint
);
create index on public.assessment_attempts (user_id, started_at desc);

create table public.assessment_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id smallint not null references public.skills (id),
  attempt_id uuid references public.assessment_attempts (id) on delete set null,
  rubric_version_id int not null references public.rubric_versions (id),
  method public.result_method not null,
  status public.result_status not null,
  level smallint check (level between 1 and 4),
  knowledge_pct smallint,
  application_pct smallint,
  -- deterministic explanation of how the level was set
  rationale text not null,
  -- optional AI explanation (validated before saving)
  ai_explanation jsonb,
  created_at timestamptz not null default now(),
  check ((status = 'assessed' and level is not null) or status = 'insufficient_evidence')
);
create index on public.assessment_results (user_id, skill_id, created_at desc);

-- Latest result per user/skill
create view public.latest_skill_results with (security_invoker = true) as
select distinct on (user_id, skill_id) *
from public.assessment_results
order by user_id, skill_id, created_at desc;

-- Self-reported skill levels (clearly separate from assessed levels)
create table public.user_skills (
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id smallint not null references public.skills (id),
  self_level smallint not null check (self_level between 1 and 4),
  updated_at timestamptz not null default now(),
  primary key (user_id, skill_id)
);

-- Practical task submissions (reviewed by an admin against the rubric)
create table public.practical_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  assessment_id int not null references public.assessments (id),
  rubric_version_id int not null references public.rubric_versions (id),
  link_url text check (link_url ~* '^https?://'),
  file_path text,
  reflection text not null check (char_length(reflection) between 20 and 3000),
  status public.submission_status not null default 'submitted',
  reviewer_id uuid references auth.users (id),
  reviewed_level smallint check (reviewed_level between 1 and 4),
  reviewer_notes text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Learning
-- ---------------------------------------------------------------------------
create table public.learning_resources (
  id serial primary key,
  skill_id smallint not null references public.skills (id),
  title text not null,
  provider text not null,
  url text not null check (url ~* '^https://'),
  kind text not null check (kind in ('course', 'video', 'article', 'practice', 'docs')),
  level_from smallint not null check (level_from between 0 and 4),
  level_to smallint not null check (level_to between 1 and 4),
  education_level public.education_level,
  language text not null default 'en',
  is_free boolean not null default true,
  embedding extensions.vector(768),
  created_at timestamptz not null default now()
);

create table public.learning_paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id smallint not null references public.skills (id),
  from_level smallint not null check (from_level between 0 and 4),
  target_level smallint not null check (target_level between 1 and 4),
  based_on_result_id uuid references public.assessment_results (id) on delete set null,
  ai_tips jsonb,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index learning_paths_active on public.learning_paths (user_id, skill_id) where archived_at is null;

create table public.learning_path_steps (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references public.learning_paths (id) on delete cascade,
  resource_id int references public.learning_resources (id) on delete set null,
  title text not null,
  detail text,
  step_kind text not null check (step_kind in ('learn', 'practice', 'evidence', 'reassess')),
  sort smallint not null,
  completed_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Competitions (curated by admins; never invented)
-- ---------------------------------------------------------------------------
create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 200),
  organizer text not null,
  category text not null,
  description text,
  deadline date,
  starts_on date,
  eligibility_levels public.education_level[] not null default '{high_school,university}',
  min_year smallint,
  max_year smallint,
  eligibility_note text,
  format public.competition_format not null default 'either',
  team_size_min smallint,
  team_size_max smallint,
  location_type public.location_type not null default 'online',
  location text,
  official_url text not null check (official_url ~* '^https?://'),
  poster_url text check (poster_url ~* '^https://'),
  is_published boolean not null default false,
  -- Sample rows exist only for local development and are labelled in the UI.
  is_sample boolean not null default false,
  source_checked_at date,
  embedding extensions.vector(768),
  search_tsv tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(organizer, '') || ' ' || coalesce(category, '') || ' ' || coalesce(description, ''))
  ) stored,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.competitions using gin (search_tsv);
create index on public.competitions (deadline);
create trigger competitions_updated before update on public.competitions
  for each row execute function public.set_updated_at();

create table public.competition_requirements (
  competition_id uuid not null references public.competitions (id) on delete cascade,
  skill_id smallint not null references public.skills (id),
  required_level smallint not null check (required_level between 1 and 4),
  primary key (competition_id, skill_id)
);

create table public.competition_bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  competition_id uuid not null references public.competitions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, competition_id)
);

-- ---------------------------------------------------------------------------
-- Teams & workspace
-- ---------------------------------------------------------------------------
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 1000),
  competition_id uuid references public.competitions (id) on delete set null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  capacity smallint not null default 5 check (capacity between 2 and 12),
  is_recruiting boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger teams_updated before update on public.teams
  for each row execute function public.set_updated_at();

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.team_role not null default 'member',
  position_title text check (char_length(position_title) <= 80),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index on public.team_members (user_id);

create table public.team_positions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  skill_id smallint references public.skills (id),
  min_level smallint check (min_level between 1 and 4),
  description text check (char_length(description) <= 500),
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.team_applications (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  position_id uuid references public.team_positions (id) on delete set null,
  message text check (char_length(message) <= 800),
  status public.request_status not null default 'pending',
  decided_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index team_applications_one_pending on public.team_applications (team_id, user_id) where status = 'pending';

create table public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  invitee_id uuid not null references auth.users (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  position_id uuid references public.team_positions (id) on delete set null,
  message text check (char_length(message) <= 800),
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index team_invitations_one_pending on public.team_invitations (team_id, invitee_id) where status = 'pending';

-- Private workspace data (members only)
create table public.team_workspaces (
  team_id uuid primary key references public.teams (id) on delete cascade,
  project_overview text check (char_length(project_overview) <= 4000),
  updated_at timestamptz not null default now()
);

create table public.team_milestones (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.team_tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  milestone_id uuid references public.team_milestones (id) on delete set null,
  title text not null check (char_length(title) between 2 and 160),
  description text check (char_length(description) <= 2000),
  assignee_id uuid references auth.users (id) on delete set null,
  status public.task_status not null default 'todo',
  due_date date,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger team_tasks_updated before update on public.team_tasks
  for each row execute function public.set_updated_at();

create table public.workspace_resources (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  url text check (url ~* '^https?://'),
  file_path text,
  file_size int,
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  check (url is not null or file_path is not null)
);

create table public.team_posts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Portfolio
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 160),
  description text check (char_length(description) <= 3000),
  role text check (char_length(role) <= 120),
  url text check (url ~* '^https?://'),
  image_path text,
  started_on date,
  ended_on date,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger projects_updated before update on public.projects
  for each row execute function public.set_updated_at();

create table public.competition_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  competition_id uuid references public.competitions (id) on delete set null,
  competition_name text not null check (char_length(competition_name) between 2 and 200),
  entered_on date,
  team_name text,
  result text check (char_length(result) <= 160),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 160),
  issuer text check (char_length(issuer) <= 160),
  awarded_on date,
  description text check (char_length(description) <= 1000),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 160),
  issuer text not null check (char_length(issuer) <= 160),
  issued_on date,
  credential_url text check (credential_url ~* '^https?://'),
  file_path text,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.skill_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id smallint not null references public.skills (id),
  kind public.evidence_kind not null,
  title text not null check (char_length(title) between 2 and 160),
  description text check (char_length(description) <= 1000),
  url text check (url ~* '^https?://'),
  file_path text,
  project_id uuid references public.projects (id) on delete cascade,
  certificate_id uuid references public.certificates (id) on delete cascade,
  competition_entry_id uuid references public.competition_entries (id) on delete cascade,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.skill_evidence (user_id, skill_id);

-- ---------------------------------------------------------------------------
-- Notifications, AI usage
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text check (link like '/%'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

create table public.ai_usage (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index on public.ai_usage (user_id, created_at desc);

create table public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  subject_id text not null default '',
  input_hash text not null,
  output jsonb not null,
  model text not null,
  created_at timestamptz not null default now(),
  unique (user_id, kind, subject_id)
);

create table public.profile_embeddings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  embedding extensions.vector(768) not null,
  input_hash text not null,
  updated_at timestamptz not null default now()
);
