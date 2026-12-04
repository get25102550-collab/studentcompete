-- The official website is optional for competitions: some only have a Google
-- Form (kept in extra_links). The https?:// check still applies when it is set.
alter table public.competitions
  alter column official_url drop not null;

notify pgrst, 'reload schema';
