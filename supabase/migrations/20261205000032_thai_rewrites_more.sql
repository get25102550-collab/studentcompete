-- Let the Thai rewrite page also cover skills, rubric level descriptors and
-- learning objective names. Changes only the thai_rewrites table added in 0031
-- (which holds nothing but rewrite proposals); no other table is touched.

-- Skills and objectives have integer ids, so the target id is stored as text.
alter table public.thai_rewrites alter column target_id type text using target_id::text;

alter table public.thai_rewrites drop constraint if exists thai_rewrites_target_table_check;
alter table public.thai_rewrites add constraint thai_rewrites_target_table_check
  check (target_table in ('question_versions', 'competitions', 'camps', 'skills', 'rubric_versions', 'learning_objectives'));

-- rubric fields are "<level>.<key>", e.g. "2.can_do"
alter table public.thai_rewrites drop constraint if exists thai_rewrites_field_check;
alter table public.thai_rewrites add constraint thai_rewrites_field_check
  check (field in ('question', 'description', 'eligibility_note', 'name_th', 'description_th', 'subskill_name_th')
         or field ~ '^[1-4]\.(can_do|evidence)$');

-- Rubric versions are append-only: an applied rewrite is a new version; this points to it.
alter table public.thai_rewrites add column if not exists new_rubric_id int references public.rubric_versions (id) on delete set null;
