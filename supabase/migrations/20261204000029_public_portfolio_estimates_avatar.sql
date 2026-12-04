-- Public portfolio (/p/[handle]) additions:
-- 1. public_skill_estimates: the AI level estimated from portfolio evidence
--    (ai_insights kind 'level_estimate', made when the owner opens /skills),
--    shown only for skills the student has not been assessed in yet, and only
--    when the owner shows skill levels publicly. Only the level and confidence
--    leave the database, never the AI's reasoning (it may cite private items).
-- 2. rubric_versions: anonymous visitors may read the current can-do
--    descriptors, so every skill on the public page can say what that level means.
-- 3. public_portfolios.avatar_path: the public page shows the same profile photo
--    as the rest of the site.

create or replace view public.public_skill_estimates as
select i.user_id, i.subject_id::smallint as skill_id,
       (i.output->>'estimated_level')::int as level,
       i.output->>'confidence' as confidence,
       i.created_at
from public.ai_insights i
join public.profiles p on p.id = i.user_id
where i.kind = 'level_estimate'
  and i.subject_id ~ '^[0-9]+$'
  and (i.output->>'estimated_level') ~ '^[1-4]$'
  and p.portfolio_public and p.show_skills_public
  and not exists (
    select 1 from public.assessment_results r
    where r.user_id = i.user_id and r.skill_id = i.subject_id::smallint
  );
grant select on public.public_skill_estimates to anon, authenticated;

drop policy if exists "rubrics: read current (anon)" on public.rubric_versions;
create policy "rubrics: read current (anon)" on public.rubric_versions for select to anon using (is_current);
grant select on public.rubric_versions to anon;

create or replace view public.public_portfolios as
select p.id, p.public_handle, public.display_name(p.full_name, p.username, p.show_username) as full_name,
       p.education_level, p.institution, p.faculty, p.academic_year, p.bio, p.show_skills_public,
       case when p.show_username and p.username is not null then null else p.full_name_en end as full_name_en,
       p.avatar_path
from public.profiles p
where p.portfolio_public and p.public_handle is not null;

notify pgrst, 'reload schema';
