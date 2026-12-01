-- Admin import from a PDF/image file or from pasted text (in addition to a link or web search).
-- A document may not contain a web address, so the source link becomes optional;
-- the admin adds the official link before approving when the AI could not find one.

alter table public.competition_imports drop constraint if exists competition_imports_source_kind_check;
alter table public.competition_imports add constraint competition_imports_source_kind_check
  check (source_kind in ('url', 'search', 'file', 'text'));

alter table public.competition_imports alter column source_url drop not null;
alter table public.competition_imports drop constraint if exists competition_imports_source_url_check;
alter table public.competition_imports add constraint competition_imports_source_url_check
  check (source_url is null or source_url ~* '^https?://');
