-- Thai rewrite page: "replace a word everywhere" and assessments text.
-- Changes only the thai_rewrites table (rewrite proposals); no other table is touched.

alter table public.thai_rewrites drop constraint if exists thai_rewrites_target_table_check;
alter table public.thai_rewrites add constraint thai_rewrites_target_table_check
  check (target_table in ('question_versions', 'competitions', 'camps', 'skills', 'rubric_versions', 'learning_objectives', 'assessments'));

alter table public.thai_rewrites drop constraint if exists thai_rewrites_field_check;
alter table public.thai_rewrites add constraint thai_rewrites_field_check
  check (field in ('question', 'description', 'eligibility_note', 'name_th', 'description_th', 'subskill_name_th', 'title', 'task_brief')
         or field ~ '^[1-4]\.(can_do|evidence)$');

-- The same text may be changed more than once (an AI rewrite, later a word replacement),
-- so keep only one PENDING proposal per text instead of one row per text forever.
alter table public.thai_rewrites drop constraint if exists thai_rewrites_target_table_target_id_field_key;
create unique index if not exists thai_rewrites_one_pending
  on public.thai_rewrites (target_table, target_id, field) where status = 'pending';
create index if not exists thai_rewrites_target on public.thai_rewrites (target_table, target_id);
