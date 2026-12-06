-- Competition categories / tracks ("ประเภทการแข่งขัน"): one competition can run
-- several contests, each with its own dates. A JSON array of
-- { "name", "deadline", "starts_on", "ends_on", "note" } in display order; dates
-- are "YYYY-MM-DD" or null. Filled by admins in the competition form, or by the
-- AI from the poster/links when empty. Adds a column only: existing rows get an
-- empty list and nothing else changes.
alter table public.competitions
  add column if not exists tracks jsonb not null default '[]'::jsonb;

alter table public.competitions
  drop constraint if exists competitions_tracks_shape;
alter table public.competitions
  add constraint competitions_tracks_shape
  check (jsonb_typeof(tracks) = 'array' and jsonb_array_length(tracks) <= 10);

notify pgrst, 'reload schema';
