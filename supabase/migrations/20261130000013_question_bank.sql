-- AI question generation, question bank and calibration.
-- Purely additive: no existing table, column, policy or function is changed.
-- The original fixed assessments (assessments / assessment_questions /
-- assessment_attempts) keep working exactly as before.
--
-- Access model
--   * Students never read these tables directly. Every student-facing read and
--     write goes through the server with the service role, after the session is
--     verified, so answer keys and other students' responses never reach a browser.
--   * Admins and question reviewers can read the bank and calibration tables.
--     Writes also go through the server (service role), which checks the role
--     and writes an audit-log row for every decision.
--   * question_responses (individual answers) are readable by nobody except the
--     service role. Analysis pages only ever see aggregated statistics.

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------
-- Question reviewers may review/approve questions but are not full admins.
-- Rows are added with SQL only (like app_admins).
create table if not exists public.question_reviewers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.question_reviewers enable row level security;
revoke all on public.question_reviewers from anon, authenticated;

create or replace function public.is_question_reviewer()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid())
      or exists (select 1 from public.question_reviewers where user_id = auth.uid());
$$;
revoke execute on function public.is_question_reviewer() from public, anon;
grant execute on function public.is_question_reviewer() to authenticated;

create policy "question_reviewers: read own" on public.question_reviewers for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.question_reviewers to authenticated;

-- ---------------------------------------------------------------------------
-- Learning objectives: the approved scope a question may draw on.
-- Versioned: content of an objective is immutable once created; a change is a
-- new row that supersedes the old one, so old questions keep pointing at the
-- scope they were written for.
-- ---------------------------------------------------------------------------
create table public.learning_objectives (
  id serial primary key,
  skill_id smallint not null references public.skills (id),
  -- sub-skill / competency inside the skill, e.g. "variables_types"
  subskill_code text not null check (subskill_code ~ '^[a-z0-9_]{2,40}$'),
  subskill_name_th text not null check (char_length(subskill_name_th) between 2 and 120),
  code text not null check (code ~ '^[A-Za-z0-9_.-]{2,40}$'),
  proficiency_level smallint not null check (proficiency_level between 1 and 4),
  description_th text not null check (char_length(description_th) between 5 and 600),
  -- topics a question may use (the approved knowledge scope)
  allowed_topics text[] not null check (cardinality(allowed_topics) between 1 and 30),
  -- topics / keywords that are explicitly out of scope at this level
  excluded_topics text[] not null default '{}',
  -- lower-case keywords that, if they appear in a question, mean it left the scope
  forbidden_terms text[] not null default '{}',
  version smallint not null default 1,
  supersedes_id int references public.learning_objectives (id),
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (skill_id, code, version)
);
create index on public.learning_objectives (skill_id, proficiency_level) where is_active;

create or replace function public.prevent_objective_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.skill_id is distinct from old.skill_id or new.code is distinct from old.code
     or new.proficiency_level is distinct from old.proficiency_level
     or new.description_th is distinct from old.description_th
     or new.allowed_topics is distinct from old.allowed_topics
     or new.excluded_topics is distinct from old.excluded_topics
     or new.forbidden_terms is distinct from old.forbidden_terms
     or new.version is distinct from old.version then
    raise exception 'Learning objectives are versioned. Create a new version instead.';
  end if;
  return new;
end $$;
create trigger learning_objectives_immutable before update on public.learning_objectives
  for each row execute function public.prevent_objective_edit();

-- ---------------------------------------------------------------------------
-- Assessment blueprints: how many questions of each difficulty, which
-- objectives must be covered. Versioned and immutable once created.
-- ---------------------------------------------------------------------------
create table public.assessment_blueprints (
  id serial primary key,
  skill_id smallint not null references public.skills (id),
  proficiency_level smallint not null check (proficiency_level between 1 and 4),
  mode text not null check (mode in ('standardized', 'practice')),
  title text not null check (char_length(title) between 3 and 160),
  version smallint not null default 1,
  total_questions smallint not null check (total_questions between 3 and 60),
  -- {"1":4,"2":5,"3":5,"4":4,"5":2}; must add up to total_questions
  difficulty_distribution jsonb not null,
  -- objectives that must be covered (null/empty = every active objective of the skill+level)
  objective_ids int[] not null default '{}',
  -- standardized only: % correct needed to demonstrate the level
  pass_pct smallint not null default 70 check (pass_pct between 30 and 100),
  time_limit_minutes smallint check (time_limit_minutes between 1 and 180),
  -- do not show the same question to the same student again within N days, when the bank allows
  repeat_window_days smallint not null default 90 check (repeat_window_days between 0 and 3650),
  supersedes_id int references public.assessment_blueprints (id),
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (skill_id, proficiency_level, mode, version)
);
create unique index blueprint_one_active on public.assessment_blueprints (skill_id, proficiency_level, mode) where is_active;

create or replace function public.prevent_blueprint_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.skill_id is distinct from old.skill_id or new.proficiency_level is distinct from old.proficiency_level
     or new.mode is distinct from old.mode or new.version is distinct from old.version
     or new.total_questions is distinct from old.total_questions
     or new.difficulty_distribution is distinct from old.difficulty_distribution
     or new.objective_ids is distinct from old.objective_ids
     or new.pass_pct is distinct from old.pass_pct then
    raise exception 'Blueprints are versioned. Create a new version instead.';
  end if;
  return new;
end $$;
create trigger assessment_blueprints_immutable before update on public.assessment_blueprints
  for each row execute function public.prevent_blueprint_edit();

-- ---------------------------------------------------------------------------
-- Question bank. question_bank is the stable identity of a question;
-- question_versions holds the immutable content of each version.
-- ---------------------------------------------------------------------------
create table public.question_bank (
  id uuid primary key default gen_random_uuid(),
  skill_id smallint not null references public.skills (id),
  objective_id int not null references public.learning_objectives (id),
  proficiency_level smallint not null check (proficiency_level between 1 and 4),
  -- the version students get in new assessments (null until one is approved)
  current_version_id uuid,
  is_retired boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.question_bank (skill_id, proficiency_level);

create table public.question_versions (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.question_bank (id) on delete restrict,
  version smallint not null,
  question_type text not null default 'mcq_single' check (question_type in ('mcq_single')),
  prompt text not null check (char_length(prompt) between 10 and 1500),
  code text check (char_length(code) <= 2000),
  -- [{"id":"a","text":"..."}], 3-5 choices
  choices jsonb not null,
  correct_choice text not null check (correct_choice ~ '^[a-e]$'),
  explanation text not null check (char_length(explanation) between 20 and 2000),
  -- per-choice reasoning for distractors {"b":"why b is wrong", ...}
  distractor_rationale jsonb,
  difficulty smallint not null check (difficulty between 1 and 5),
  -- draft → validated / needs_review / rejected → approved → superseded / retired
  status text not null default 'draft'
    check (status in ('draft', 'validated', 'needs_review', 'rejected', 'approved', 'superseded', 'retired')),
  -- result of every validation stage: {"stages":[{"stage":"scope","ok":true,"detail":"..."}], ...}
  validation jsonb not null default '{}',
  source text not null default 'ai' check (source in ('ai', 'human', 'calibration')),
  generation_model text,
  parent_version_id uuid references public.question_versions (id),
  content_hash text not null,
  embedding extensions.vector(768),
  created_by uuid references auth.users (id) on delete set null,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 1000),
  created_at timestamptz not null default now(),
  unique (question_id, version)
);
create index on public.question_versions (status);
create index on public.question_versions (content_hash);
create index on public.question_versions using gin (prompt extensions.gin_trgm_ops);

alter table public.question_bank
  add constraint question_bank_current_version_fk foreign key (current_version_id) references public.question_versions (id);

-- Content of a version never changes after it is written. Only review fields
-- (status, reviewer, note, validation results, embedding) may be updated.
create or replace function public.prevent_question_version_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.question_id is distinct from old.question_id or new.version is distinct from old.version
     or new.prompt is distinct from old.prompt or new.code is distinct from old.code
     or new.choices is distinct from old.choices or new.correct_choice is distinct from old.correct_choice
     or new.explanation is distinct from old.explanation or new.difficulty is distinct from old.difficulty
     or new.question_type is distinct from old.question_type then
    raise exception 'Question versions are immutable. Create a new version instead.';
  end if;
  -- A version that students have seen can never go back to an unpublished state.
  if old.status in ('approved', 'superseded', 'retired') and new.status not in ('approved', 'superseded', 'retired') then
    raise exception 'A published question version cannot return to review.';
  end if;
  return new;
end $$;
create trigger question_versions_immutable before update on public.question_versions
  for each row execute function public.prevent_question_version_edit();

create or replace function public.prevent_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Rows in % are append-only.', tg_table_name;
end $$;
create trigger question_versions_no_delete before delete on public.question_versions
  for each row execute function public.prevent_delete();

-- ---------------------------------------------------------------------------
-- Student attempts on bank-based assessments
-- ---------------------------------------------------------------------------
create table public.bank_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id smallint not null references public.skills (id),
  proficiency_level smallint not null check (proficiency_level between 1 and 4),
  blueprint_id int not null references public.assessment_blueprints (id),
  mode text not null check (mode in ('standardized', 'practice')),
  -- how many times this student has started this skill+level+mode before (1 = first)
  attempt_number int not null default 1,
  -- the student's assessed level for the skill when they started (for calibration)
  student_level_at_start smallint check (student_level_at_start between 1 and 4),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  correct_count smallint,
  answered_count smallint,
  total_count smallint,
  score_pct smallint,
  passed boolean,
  -- deterministic explanation of the outcome shown to the student
  decision_note text,
  result_id uuid references public.assessment_results (id) on delete set null,
  -- practice only: running adaptive state {"difficulty":2,"streak":0}
  adaptive_state jsonb
);
create index on public.bank_attempts (user_id, started_at desc);
create index on public.bank_attempts (blueprint_id, status);

create table public.assessment_question_assignments (
  attempt_id uuid not null references public.bank_attempts (id) on delete cascade,
  position smallint not null check (position between 1 and 60),
  question_version_id uuid not null references public.question_versions (id),
  objective_id int not null references public.learning_objectives (id),
  difficulty smallint not null check (difficulty between 1 and 5),
  shown_at timestamptz,
  answered_at timestamptz,
  primary key (attempt_id, position),
  unique (attempt_id, question_version_id)
);
create index on public.assessment_question_assignments (question_version_id);

-- One row per answered or skipped question. Append-only.
create table public.question_responses (
  id bigserial primary key,
  attempt_id uuid not null references public.bank_attempts (id) on delete cascade,
  position smallint not null,
  question_version_id uuid not null references public.question_versions (id),
  question_id uuid not null references public.question_bank (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id smallint not null,
  proficiency_level smallint not null,
  objective_id int not null,
  difficulty smallint not null,
  mode text not null check (mode in ('standardized', 'practice')),
  selected_choice text check (selected_choice ~ '^[a-e]$'),
  is_correct boolean not null,
  skipped boolean not null default false,
  response_ms integer check (response_ms >= 0),
  -- how many times this student had seen this question (any version) before + 1
  exposure_number int not null default 1,
  attempt_number int not null default 1,
  created_at timestamptz not null default now(),
  unique (attempt_id, position),
  check ((skipped and selected_choice is null and not is_correct) or (not skipped and selected_choice is not null))
);
create index on public.question_responses (question_version_id);
create index on public.question_responses (user_id, question_id);
create trigger question_responses_no_update before update on public.question_responses
  for each row execute function public.prevent_delete();

-- ---------------------------------------------------------------------------
-- Calibration
-- ---------------------------------------------------------------------------
-- Single-row settings (thresholds are operational defaults, not proof of validity).
create table public.calibration_settings (
  id boolean primary key default true check (id),
  insufficient_below int not null default 30,
  preliminary_from int not null default 30,
  candidate_from int not null default 50,
  reliable_from int not null default 100,
  -- minimum share of responses that must come from distinct students
  min_unique_ratio numeric not null default 0.8,
  -- new AI questions that pass every validation stage still wait for a human
  auto_approve_validated boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (preliminary_from <= candidate_from and candidate_from <= reliable_from)
);
insert into public.calibration_settings (id) values (true) on conflict do nothing;

create table public.calibration_runs (
  id uuid primary key default gen_random_uuid(),
  triggered_by uuid references auth.users (id) on delete set null,
  trigger text not null check (trigger in ('manual', 'scheduled')),
  status text not null default 'running' check (status in ('running', 'completed', 'failed')),
  settings jsonb not null,
  summary jsonb,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- Deterministic statistics per question version and assessment mode, one row per run.
create table public.question_performance_statistics (
  id bigserial primary key,
  run_id uuid not null references public.calibration_runs (id) on delete cascade,
  question_version_id uuid not null references public.question_versions (id),
  mode text not null check (mode in ('standardized', 'practice')),
  total_responses int not null,
  valid_responses int not null,
  unique_students int not null,
  skipped int not null,
  correct int not null,
  difficulty_index numeric,
  point_biserial numeric,
  upper_lower_index numeric,
  mean_ms int,
  median_ms int,
  p25_ms int,
  p75_ms int,
  -- {"a":{"n":10,"upper":4,"lower":1},...}
  distractors jsonb not null default '{}',
  -- {"1":3,"2":10,...,"none":4} levels of the students who answered
  student_levels jsonb not null default '{}',
  sample_tier text not null check (sample_tier in ('insufficient', 'preliminary', 'candidate', 'reliable')),
  flags text[] not null default '{}',
  limitations text[] not null default '{}',
  computed_at timestamptz not null default now()
);
create index on public.question_performance_statistics (question_version_id, computed_at desc);
create index on public.question_performance_statistics (run_id);

create table public.calibration_recommendations (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.calibration_runs (id) on delete set null,
  stats_id bigint references public.question_performance_statistics (id) on delete set null,
  question_version_id uuid not null references public.question_versions (id),
  action text not null check (action in ('keep', 'adjust_difficulty', 'rewrite_wording', 'improve_choices', 'fix_answer_key', 'replace', 'retire', 'expert_review')),
  -- 'rule' = deterministic flag rules, 'ai' = Gemini analysis on top of the statistics
  origin text not null check (origin in ('rule', 'ai')),
  significance text not null default 'major' check (significance in ('minor', 'major')),
  rationale text not null,
  evidence jsonb not null default '{}',
  ai_model text,
  proposed_version_id uuid references public.question_versions (id),
  proposed_difficulty smallint check (proposed_difficulty between 1 and 5),
  status text not null default 'open' check (status in ('open', 'approved', 'rejected', 'superseded')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on public.calibration_recommendations (status, created_at desc);
create index on public.calibration_recommendations (question_version_id);

create table public.calibration_approvals (
  id uuid primary key default gen_random_uuid(),
  recommendation_id uuid not null references public.calibration_recommendations (id),
  reviewer_id uuid references auth.users (id) on delete set null,
  decision text not null check (decision in ('approved', 'rejected')),
  note text check (char_length(note) <= 1000),
  published_version_id uuid references public.question_versions (id),
  created_at timestamptz not null default now()
);
-- Append-only, except that deleting a reviewer's account clears the reference.
create or replace function public.append_only_except_user_null()
returns trigger language plpgsql set search_path = '' as $$
declare col text := tg_argv[0];
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) ->> col) is null
     and (to_jsonb(new) - col) = (to_jsonb(old) - col) then
    return new;
  end if;
  raise exception 'Rows in % are append-only.', tg_table_name;
end $$;
create trigger calibration_approvals_append_only before update or delete on public.calibration_approvals
  for each row execute function public.append_only_except_user_null('reviewer_id');

create table public.calibration_audit_logs (
  id bigserial primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.calibration_audit_logs (created_at desc);
create trigger calibration_audit_logs_append_only before update or delete on public.calibration_audit_logs
  for each row execute function public.append_only_except_user_null('actor_id');

-- When the bank cannot fill a blueprint, the shortfall is recorded so a
-- reviewer (or the daily job) can generate more questions for that slot.
create table public.question_generation_requests (
  id uuid primary key default gen_random_uuid(),
  skill_id smallint not null references public.skills (id),
  proficiency_level smallint not null check (proficiency_level between 1 and 4),
  objective_id int references public.learning_objectives (id),
  difficulty smallint not null check (difficulty between 1 and 5),
  needed smallint not null check (needed between 1 and 50),
  reason text not null,
  status text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index generation_request_one_open on public.question_generation_requests (skill_id, proficiency_level, coalesce(objective_id, 0), difficulty) where status = 'open';

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.learning_objectives enable row level security;
alter table public.assessment_blueprints enable row level security;
alter table public.question_bank enable row level security;
alter table public.question_versions enable row level security;
alter table public.bank_attempts enable row level security;
alter table public.assessment_question_assignments enable row level security;
alter table public.question_responses enable row level security;
alter table public.calibration_settings enable row level security;
alter table public.calibration_runs enable row level security;
alter table public.question_performance_statistics enable row level security;
alter table public.calibration_recommendations enable row level security;
alter table public.calibration_approvals enable row level security;
alter table public.calibration_audit_logs enable row level security;
alter table public.question_generation_requests enable row level security;

-- Nobody but the service role writes; reviewers read. Students: nothing direct.
revoke all on public.learning_objectives, public.assessment_blueprints, public.question_bank, public.question_versions,
  public.bank_attempts, public.assessment_question_assignments, public.question_responses, public.calibration_settings,
  public.calibration_runs, public.question_performance_statistics, public.calibration_recommendations,
  public.calibration_approvals, public.calibration_audit_logs, public.question_generation_requests
  from anon, authenticated;

grant select on public.learning_objectives, public.assessment_blueprints, public.question_bank, public.question_versions,
  public.calibration_settings, public.calibration_runs, public.question_performance_statistics,
  public.calibration_recommendations, public.calibration_approvals, public.calibration_audit_logs,
  public.question_generation_requests to authenticated;

create policy "objectives: reviewers read" on public.learning_objectives for select to authenticated using (public.is_question_reviewer());
create policy "blueprints: reviewers read" on public.assessment_blueprints for select to authenticated using (public.is_question_reviewer());
create policy "bank: reviewers read" on public.question_bank for select to authenticated using (public.is_question_reviewer());
create policy "versions: reviewers read" on public.question_versions for select to authenticated using (public.is_question_reviewer());
create policy "cal settings: reviewers read" on public.calibration_settings for select to authenticated using (public.is_question_reviewer());
create policy "cal runs: reviewers read" on public.calibration_runs for select to authenticated using (public.is_question_reviewer());
create policy "stats: reviewers read" on public.question_performance_statistics for select to authenticated using (public.is_question_reviewer());
create policy "recs: reviewers read" on public.calibration_recommendations for select to authenticated using (public.is_question_reviewer());
create policy "approvals: reviewers read" on public.calibration_approvals for select to authenticated using (public.is_question_reviewer());
create policy "audit: reviewers read" on public.calibration_audit_logs for select to authenticated using (public.is_question_reviewer());
create policy "gen requests: reviewers read" on public.question_generation_requests for select to authenticated using (public.is_question_reviewer());
-- bank_attempts, assessment_question_assignments, question_responses: no policies
-- at all. Only the server (service role) reads them, always filtered by the
-- verified user id, and analytics read only aggregates.

-- Duplicate detection helper: closest existing question prompts for a skill (trigram similarity).
create or replace function public.similar_question_prompts(p_skill smallint, p_prompt text, p_limit int default 5)
returns table (version_id uuid, prompt text, similarity real)
language sql stable security definer set search_path = '' as $$
  select v.id, v.prompt, extensions.similarity(v.prompt, p_prompt)
  from public.question_versions v
  join public.question_bank b on b.id = v.question_id
  where b.skill_id = p_skill and v.status not in ('rejected')
  order by extensions.similarity(v.prompt, p_prompt) desc
  limit greatest(1, least(p_limit, 20));
$$;
revoke execute on function public.similar_question_prompts(smallint, text, int) from public, anon, authenticated;
grant execute on function public.similar_question_prompts(smallint, text, int) to service_role;

-- Semantic duplicate helper (only rows that have an embedding).
create or replace function public.nearest_question_embeddings(p_skill smallint, p_embedding extensions.vector(768), p_limit int default 3)
returns table (version_id uuid, prompt text, similarity double precision)
language sql stable security definer set search_path = '' as $$
  select v.id, v.prompt, 1 - (v.embedding operator(extensions.<=>) p_embedding)
  from public.question_versions v
  join public.question_bank b on b.id = v.question_id
  where b.skill_id = p_skill and v.embedding is not null and v.status not in ('rejected')
  order by v.embedding operator(extensions.<=>) p_embedding
  limit greatest(1, least(p_limit, 20));
$$;
revoke execute on function public.nearest_question_embeddings(smallint, extensions.vector, int) from public, anon, authenticated;
grant execute on function public.nearest_question_embeddings(smallint, extensions.vector, int) to service_role;

-- ---------------------------------------------------------------------------
-- Starter framework: Python Level 1 (the example scope from the spec).
-- Other skills/levels are added by reviewers in /admin/questions/framework.
-- ---------------------------------------------------------------------------
insert into public.learning_objectives (skill_id, subskill_code, subskill_name_th, code, proficiency_level, description_th, allowed_topics, excluded_topics, forbidden_terms) values
  (101, 'variables', 'ตัวแปรและการกำหนดค่า', 'PY1.VAR', 1,
   'อธิบายและใช้ตัวแปร การตั้งชื่อตัวแปร และการกำหนดค่าด้วยเครื่องหมาย = ได้ถูกต้อง',
   '{ตัวแปร (variables),การกำหนดค่า (assignment),กฎการตั้งชื่อตัวแปร,การกำหนดค่าใหม่ให้ตัวแปรเดิม}',
   '{การเขียนโปรแกรมเชิงวัตถุ,คลาส,ฟังก์ชันที่ผู้ใช้สร้าง,ลูป,โครงสร้างข้อมูล (list, dict, set),ไลบรารีภายนอก,machine learning}',
   '{class ,def ,lambda,import ,for ,while ,append(,dict(,set(,numpy,pandas,try:,except,yield,__init__}'),
  (101, 'data_types', 'ชนิดข้อมูลพื้นฐาน', 'PY1.TYPES', 1,
   'จำแนกชนิดข้อมูลพื้นฐาน int, float, str, bool และแปลงชนิดข้อมูลด้วย int(), float(), str() ได้',
   '{int,float,str,bool,type(),การแปลงชนิดข้อมูล int() float() str(),ตัวดำเนินการคณิตศาสตร์พื้นฐาน + - * / // %,การต่อสตริงด้วย +}',
   '{list,dict,tuple,set,คลาส,ไลบรารีภายนอก,ลูป}',
   '{class ,def ,lambda,import ,for ,while ,append(,dict(,set(,numpy,pandas,try:,except,yield}'),
  (101, 'syntax', 'ไวยากรณ์พื้นฐาน', 'PY1.SYNTAX', 1,
   'อ่านและเขียนคำสั่ง Python พื้นฐานได้ถูกไวยากรณ์ รวมถึงคอมเมนต์ และลำดับการทำงานของคำสั่งจากบนลงล่าง',
   '{ลำดับการทำงานของคำสั่ง,คอมเมนต์ (#),การเยื้องบรรทัดเบื้องต้น,ข้อผิดพลาดทางไวยากรณ์ที่พบบ่อย (SyntaxError, NameError)}',
   '{ฟังก์ชันที่ผู้ใช้สร้าง,ลูป,คลาส,การจัดการข้อผิดพลาดด้วย try/except,ไลบรารีภายนอก}',
   '{class ,def ,lambda,import ,for ,while ,append(,numpy,pandas,try:,except,yield}'),
  (101, 'io', 'การรับและแสดงผลข้อมูลอย่างง่าย', 'PY1.IO', 1,
   'ใช้ print() และ input() รับและแสดงผลข้อมูล รวมถึงรู้ว่า input() คืนค่าเป็น str',
   '{print(),input(),การแสดงผลหลายค่าใน print,f-string อย่างง่าย,input() คืนค่าเป็น str}',
   '{การอ่านเขียนไฟล์,ลูป,ฟังก์ชันที่ผู้ใช้สร้าง,ไลบรารีภายนอก}',
   '{class ,def ,lambda,import ,for ,while ,open(,numpy,pandas,try:,except,yield}');

insert into public.assessment_blueprints (skill_id, proficiency_level, mode, title, total_questions, difficulty_distribution, pass_pct, time_limit_minutes) values
  (101, 1, 'standardized', 'Python ระดับ 1: แบบประเมินมาตรฐาน', 20, '{"1":4,"2":5,"3":5,"4":4,"5":2}', 70, 25),
  (101, 1, 'practice', 'Python ระดับ 1: ฝึกทำแบบปรับระดับ', 10, '{"1":2,"2":2,"3":2,"4":2,"5":2}', 70, null);
