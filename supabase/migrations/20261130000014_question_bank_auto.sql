-- Automatic mode for the question bank (additive, safe to run more than once).
-- AI may propose learning objectives (content scope). A proposal stays inactive
-- and invisible to question generation until a person approves it.
--   null       = written by a person (as before)
--   proposed   = proposed by AI, waiting for approval (is_active = false)
--   approved   = proposed by AI and approved (is_active = true)
--   rejected   = proposed by AI and rejected (never used, never proposed again for that skill)
alter table public.learning_objectives
  add column if not exists proposal_status text
  check (proposal_status in ('proposed', 'approved', 'rejected'));

create index if not exists learning_objectives_proposed_idx
  on public.learning_objectives (skill_id) where proposal_status = 'proposed';

-- Level tests: 10 questions, 2 at each difficulty D1-D5, 15 minutes.
-- Any active level test still on an earlier default (20 questions 4/5/5/4/2, or 50 questions
-- 10 each) gets a new version; the old version stays (inactive) so past attempts keep pointing at it.
-- Safe to run again: only blueprints still on an earlier default are touched.
do $$
declare b record; v smallint;
begin
  for b in
    select * from public.assessment_blueprints
    where is_active and mode = 'standardized'
      and ((total_questions = 20 and difficulty_distribution = '{"1":4,"2":5,"3":5,"4":4,"5":2}'::jsonb)
        or (total_questions = 50 and difficulty_distribution = '{"1":10,"2":10,"3":10,"4":10,"5":10}'::jsonb))
  loop
    select max(version) + 1 into v from public.assessment_blueprints
      where skill_id = b.skill_id and proficiency_level = b.proficiency_level and mode = 'standardized';
    update public.assessment_blueprints set is_active = false where id = b.id;
    insert into public.assessment_blueprints
      (skill_id, proficiency_level, mode, title, version, total_questions, difficulty_distribution,
       objective_ids, pass_pct, time_limit_minutes, repeat_window_days, supersedes_id, created_by)
    values
      (b.skill_id, b.proficiency_level, 'standardized', b.title, v, 10, '{"1":2,"2":2,"3":2,"4":2,"5":2}'::jsonb,
       b.objective_ids, b.pass_pct, 15, b.repeat_window_days, b.id, b.created_by);
  end loop;
end $$;
