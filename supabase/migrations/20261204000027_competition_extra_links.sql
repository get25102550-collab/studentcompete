-- Extra links on a competition beyond the official website: a Google Form to
-- register or submit work, a Facebook page, a LINE OpenChat, a rules document
-- and so on. A JSON array of { "label", "url", "note" } in display order:
-- label is the heading students see, note says what the link is for.
alter table public.competitions
  add column if not exists extra_links jsonb not null default '[]'::jsonb;

alter table public.competitions
  drop constraint if exists competitions_extra_links_shape;
alter table public.competitions
  add constraint competitions_extra_links_shape
  check (jsonb_typeof(extra_links) = 'array' and jsonb_array_length(extra_links) <= 8);

notify pgrst, 'reload schema';
