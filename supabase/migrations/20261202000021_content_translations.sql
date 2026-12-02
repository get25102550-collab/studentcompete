-- English versions of database content shown to students in English mode
-- (question bank questions, choices and explanations, objective names, test titles).
-- Filled on demand by the server with AI and reused by everyone; keyed by a hash of the Thai text,
-- so a new question version gets its own translation. Server-only (service role).
-- Safe to run more than once.
create table if not exists public.content_translations (
  hash text primary key check (char_length(hash) = 32),
  th text not null check (char_length(th) between 1 and 4000),
  en text not null check (char_length(en) between 1 and 8000),
  model text not null,
  created_at timestamptz not null default now()
);
alter table public.content_translations enable row level security;
revoke all on public.content_translations from anon, authenticated;
