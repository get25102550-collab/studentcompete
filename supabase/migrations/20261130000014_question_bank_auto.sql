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
