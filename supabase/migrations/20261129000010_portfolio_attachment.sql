-- Full portfolio attachment: an external link (e.g. Google Drive) and/or a PDF
-- stored in the private "portfolio" bucket under the owner's folder.

alter table public.profiles
  add column if not exists portfolio_url text
    check (portfolio_url is null or (char_length(portfolio_url) <= 500 and portfolio_url ~* '^https://[^\s]+$')),
  add column if not exists portfolio_file_path text
    -- The file must live in the owner's own folder, so a user can never point
    -- their profile at somebody else's private file.
    check (portfolio_file_path is null or (
      char_length(portfolio_file_path) <= 200
      and split_part(portfolio_file_path, '/', 1) = id::text
      and portfolio_file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'));

-- Expose both on the public portfolio view (new columns are appended at the end,
-- which "create or replace view" allows). Rows are still limited to portfolios
-- the owner made public.
create or replace view public.public_portfolios as
select p.id, p.public_handle, p.full_name, p.education_level, p.institution, p.faculty,
       p.academic_year, p.bio, p.show_skills_public, p.portfolio_url, p.portfolio_file_path
from public.profiles p
where p.portfolio_public and p.public_handle is not null;
grant select on public.public_portfolios to anon, authenticated;
