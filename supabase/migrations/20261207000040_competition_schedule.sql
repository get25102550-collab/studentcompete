-- Competition schedule ("กำหนดการ") with headings the admin writes: a JSON array of
-- { "label", "date", "end_date" } in display order ("YYYY-MM-DD"; end_date may be
-- null). deadline and starts_on stay as columns, derived from it by the app, so
-- sorting and reminder emails are unchanged. Adds a column only; existing rows get
-- an empty list (the form shows their deadline / start date as the first rows).
alter table public.competitions
  add column if not exists schedule jsonb not null default '[]'::jsonb;

alter table public.competitions
  drop constraint if exists competitions_schedule_shape;
alter table public.competitions
  add constraint competitions_schedule_shape
  check (jsonb_typeof(schedule) = 'array' and jsonb_array_length(schedule) <= 12);

notify pgrst, 'reload schema';
