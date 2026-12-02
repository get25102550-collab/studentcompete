-- Public bucket for competition and camp posters uploaded by admins.
-- The app also creates this bucket on the first upload if it is missing, so
-- running this file is optional. Uploads go through one-time signed URLs made
-- by the server after an admin check, so no insert policy is needed here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('posters', 'posters', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
