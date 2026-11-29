-- Undo the full-portfolio attachment (Drive link / PDF). Safe to run whether or
-- not 20261129000010_portfolio_attachment.sql was ever applied.
drop view if exists public.public_portfolios;
create view public.public_portfolios as
select p.id, p.public_handle, p.full_name, p.education_level, p.institution, p.faculty,
       p.academic_year, p.bio, p.show_skills_public
from public.profiles p
where p.portfolio_public and p.public_handle is not null;
grant select on public.public_portfolios to anon, authenticated;

alter table public.profiles drop column if exists portfolio_url;
alter table public.profiles drop column if exists portfolio_file_path;
