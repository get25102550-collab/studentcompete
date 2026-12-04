-- Extra images for a competition (beyond the main poster): photos from past
-- years, the prize list, the schedule and so on. Admins upload them to the
-- public "posters" bucket; this column keeps their URLs in display order.
alter table public.competitions
  add column if not exists gallery_urls text[] not null default '{}';

alter table public.competitions
  drop constraint if exists competitions_gallery_urls_max;
alter table public.competitions
  add constraint competitions_gallery_urls_max check (cardinality(gallery_urls) <= 12);

notify pgrst, 'reload schema';
