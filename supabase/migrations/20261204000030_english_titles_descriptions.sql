-- Optional English versions of a competition's or camp's title and description,
-- written by an admin. English-mode pages show them when present and fall back to
-- the Thai original otherwise. Nullable, no default: existing rows are unchanged.
alter table public.competitions
  add column if not exists title_en text,
  add column if not exists description_en text;
alter table public.camps
  add column if not exists title_en text,
  add column if not exists description_en text;

alter table public.competitions drop constraint if exists competitions_english_length;
alter table public.competitions add constraint competitions_english_length
  check (char_length(coalesce(title_en, '')) <= 200 and char_length(coalesce(description_en, '')) <= 4000);
alter table public.camps drop constraint if exists camps_english_length;
alter table public.camps add constraint camps_english_length
  check (char_length(coalesce(title_en, '')) <= 200 and char_length(coalesce(description_en, '')) <= 4000);

notify pgrst, 'reload schema';
