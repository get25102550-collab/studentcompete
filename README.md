# StudentCompete

Web app for high-school and university students: assess skills against explicit rubrics, follow a learning path, find competitions that fit, form teams and work in a private team workspace, and build an evidence-based portfolio. UI is Thai-first; the landing page has a Thai/English toggle.

Stack: Next.js 16 (App Router, server actions, `src/proxy.ts`), React 19, Supabase (Postgres + RLS, Auth, Storage, pgvector), Google Gemini (Flash for explanations, `gemini-embedding-001` for semantic search), `motion` for animation, Vitest + Playwright for tests.

## Setup (local)

Requirements: Node 20+, Docker, the Supabase CLI (`npx supabase`).

```bash
npm install --legacy-peer-deps      # vitest/@types/node peer range
npx supabase start                  # local Postgres, Auth, Storage, Mailpit
npx supabase db reset               # runs supabase/migrations + supabase/seed.sql
cp .env.example .env.local          # fill with the values printed by `supabase start`
npm run dev                         # http://localhost:3000
```

Local auth emails (confirmation, password reset) are caught by Mailpit at http://127.0.0.1:54324.

`supabase/seed.sql` adds **5 fictional sample competitions** (marked `is_sample`, shown as “(ตัวอย่าง)”). It is for local development only.

### Make yourself an admin

Admins curate competitions and review practical tasks (`/admin`). There is no UI to grant admin, on purpose:

```sql
insert into public.app_admins (user_id) select id from auth.users where email = 'you@example.com';
```

## Environment variables

| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | Publishable (anon) key; everything it does goes through RLS |
| `SUPABASE_SECRET_KEY` | **server only** | Secret / service-role key. Used only to score tests, write results, review submissions and sign public portfolio files. Never prefix with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | server | Public URL, used in auth email redirects. Must match the host users browse on |
| `GEMINI_API_KEY` | **server only** | Optional. Without it AI buttons show “AI ยังไม่พร้อมใช้งาน”; all deterministic features work |
| `GEMINI_MODEL` | server | Default `gemini-2.5-flash` |
| `GEMINI_EMBEDDING_MODEL` | server | Default `gemini-embedding-001` (768 dims) |
| `AI_RATE_LIMIT_PER_HOUR` | server | Per-user AI calls per hour (default 30) |
| `RESEND_API_KEY` | **server only** | Optional. Resend key for notification emails. Without it nothing is sent |
| `EMAIL_FROM` | server | Sender, on a domain verified in Resend, e.g. `StudentCompete <noreply@studentcompete.online>` |
| `CRON_SECRET` | **server only** | Vercel Cron bearer token (calibration, discovery, email jobs) |
| `AI_QUESTION_RATE_LIMIT_PER_HOUR` | server | AI calls per hour for question bank work by reviewers (default 120), so automatic mode can fill assessments |
| `CRON_SECRET` | **server only** | Random string. Vercel Cron sends it to `/api/cron/calibration` (daily question statistics). Without it the daily job is refused; admins can still run the analysis by hand |

## Deploying (Vercel + Supabase)

1. Create a Supabase project. Link and push the schema: `npx supabase link --project-ref <ref>` then `npx supabase db push`. **Do not run `seed.sql` in production.**
2. Supabase → Authentication → URL configuration: Site URL = your domain; add `https://<domain>/auth/callback` to Redirect URLs.
3. Turn on email confirmation (on by default in hosted projects; it is off in `supabase/config.jsonc` only for local dev) and configure a real SMTP provider — the built-in mailer is rate-limited.
4. Storage buckets (`avatars`, `portfolio`, `workspace`) and their policies are created by the migrations; verify they exist and are private.
5. Vercel: import the repo, set the env vars above (secret ones as server-only), deploy.
6. Grant an admin (SQL above) and add **real, verified competitions** in `/admin`. Publishing requires a “source checked” date.
7. Optional: set `GEMINI_API_KEY`. Saving a competition in `/admin` then stores its embedding for semantic search.

## Tests

```bash
npm run lint && npm run typecheck
npm test                    # unit: question validation/selection/statistics, scoring, readiness matching, team matching, validation, upload sniffing, learning path
npm run test:integration    # RLS with two real accounts against the running local Supabase (reads .env.local)
npm run build && npm start  # then, in another terminal:
npm run test:e2e            # Playwright: landing, sign-up/onboarding, assessment, competitions, teams, portfolio, password reset
```

If Playwright can't download its browser, point it at an installed Chrome: `PW_CHROME_PATH=/usr/bin/google-chrome npm run test:e2e`. The e2e base URL must be the same host as `NEXT_PUBLIC_SITE_URL` (default `http://localhost:3000`).

## How the important parts work

- **Auth & sessions** — Supabase Auth with cookie sessions (`@supabase/ssr`). `src/proxy.ts` refreshes the session and redirects anonymous users to `/login`; every page and action re-checks the user on the server (`requireOnboardedUser`).
- **Isolation** — RLS on every table. User IDs are always taken from the session, never from the form. Answer keys are hidden with column grants; results/attempts can only be written by the server after it verifies the attempt. Team workspace data and files are members-only. Profiles are private by default; the teammate directory shows only students who opted in; public portfolios show only items marked public.
- **Skill levels** — deterministic and explainable (`src/lib/domain/scoring.ts`): knowledge <50% → L1; knowledge ≥70% and application ≥70% → L3; otherwise L2. Tests cap at L3; L4 only from a reviewed practical task. “Not assessed” and “insufficient evidence” are real states, never guessed. Results are append-only; rubrics are versioned and immutable.
- **Matching** — deterministic readiness (`src/lib/domain/matching.ts`): *Ready to Challenge* (all requirements met), *Growth Opportunity* (small gap), *Future Target*; ineligible competitions are not recommended. Every recommendation lists its reasons.
- **AI** — Gemini only explains and suggests (profile summary, result explanation, match explanation, learning-path tips, team task breakdown). Output is validated with zod JSON schemas, cached, rate-limited and logged. On failure the UI says so plainly; it never shows fabricated output.
- **Uploads** — type + size limits in the bucket config and in the server, with magic-byte sniffing (`src/lib/uploads.ts`), random file names, private buckets, short-lived signed URLs.

## Question bank, AI question generation and calibration

Admin area: `/admin/questions` (admins, plus users listed in `public.question_reviewers`). Students see bank-based tests on `/assessments` once a blueprint is active. The original fixed tests are unchanged and keep working side by side.

- **Scope first.** Every question belongs to a versioned learning objective (`learning_objectives`) with allowed topics, excluded topics and forbidden terms. Python Level 1 ships as a starter scope; add others in *กรอบสมรรถนะ*.
- **Automatic mode** (`auto-service.ts`, needs migration `20261130000014`): on the question bank home page an admin presses *ให้ AI เริ่มทำงาน*. Step by step, Gemini proposes learning objectives for every skill at levels 1–3 (kept inactive until approved), approved scopes get default blueprints (10-question level test, 2 per difficulty, 15 minutes; 10-question practice). Active level tests on an earlier default (20 or 50 questions) get a new 10-question version, and Gemini writes questions for whichever assessment is most short until each skill + level has 4 questions per difficulty (twice what a test uses). The admin only approves: scopes per skill or all at once, and every fully checked question with one button. Questions the AI review was unsure about still need to be opened one by one. Steps run while the page is open (about a minute each).
- **Generation** (`src/lib/question-bank/ai.ts`, Gemini): one call writes questions for one objective + difficulty (D1–D5 inside a proficiency level); a second, independent call solves each question without the key and judges scope, level and ambiguity.
- **Validation** (`validation.ts`): 8 stages. Deterministic checks (structure, answer key present, forbidden terms, difficulty, ambiguity patterns, exact/near/semantic duplicates) can only be made stricter by the AI review. Outcome: rejected / needs human review / validated. Nothing reaches students until a person approves it (auto-approve is an explicit, off-by-default setting).
- **Selection** (`selection.ts`): standardized tests fill the blueprint's difficulty distribution exactly, balance objectives, avoid questions the student saw recently, and are seeded by attempt id (reproducible). If the bank cannot fill a blueprint the test is not served and a shortfall is recorded for admins. Practice mode adapts difficulty (two right → harder, wrong → easier) and targets weak sub-skills; it never changes a skill level.
- **Scoring** (`scoring.ts`): a standardized pass records the tested level (tests still cap at Level 3 and never lower an existing level). Practice scores are shown as practice only.
- **Responses** (`question_responses`): append-only, with server-side response time, exposure number and attempt number. Only the service role can read them; analysis pages show aggregates.
- **Statistics** (`stats.ts`, deterministic): valid = completed attempt, the student's first exposure, not skipped, plausible time. Tiers by unique students (30 / 50 / 100, configurable). Difficulty index, point-biserial (rest score), upper/lower 27%, response-time quartiles, distractor analysis, flags and stated limitations. Runs daily (`vercel.json` cron) or on demand.
- **Calibration**: rule-based recommendations only from the "candidate" tier up; admins can ask Gemini to interpret the statistics and draft a revision. Every change is a new question version that must be validated and approved (major changes by an admin). Old versions, responses and results are never changed. Every decision is in `calibration_audit_logs` (append-only).

## Email notifications

Four types, each switchable per student (Settings → อีเมลแจ้งเตือน, or the no-login link at the bottom of every email, plus RFC 8058 one-click unsubscribe):

1. **Announcements** — admins write and send them in `/admin/email` (test-send to yourself first). Also added to in-app notifications.
2. **Daily digest** — `/api/cron/email-daily`, 18:00 Bangkok. New competitions and camps (by `published_at`) matching the student's interests and eligibility (`src/lib/email/matching.ts`). Sent only when there is something new; each item at most once per student.
3. **Teams** — an invitation emails the invitee right away (`after()` in `inviteStudent`); new teams recruiting for a matching competition/skill go in the daily digest.
4. **Assessment reminder** — `/api/cron/email-weekly`, Sundays 18:00 Bangkok, suggesting up to 3 related skills. Skipped for students who assessed something that week.

Every send is logged in `email_log` (one "sent" row per user/kind/ref, so retried cron runs don't double-send).

## Known limitations

- No real competition data ships with the app; admins must add verified listings.
- Avatars are shown on the profile page; elsewhere the app shows initials.
- Team workspace is not real-time (changes appear on refresh/navigation).
- Practical-task review and competition curation need at least one admin.
- AI features were built against the Gemini API but were **not exercised with a real key** in this build; without a key they show the “not available” state.
- Account deletion is by request to an admin (no self-service button yet).
- Legal pages are drafts and need legal review (PDPA).

## Production checklist

- [ ] Supabase project created, migrations pushed, `seed.sql` **not** applied
- [ ] Site URL + redirect URLs set; email confirmation on; custom SMTP configured
- [ ] Env vars set in hosting; `SUPABASE_SECRET_KEY` and `GEMINI_API_KEY` are server-only
- [ ] Storage buckets present and private
- [ ] Admin user granted; real competitions added with verified sources
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` pass; integration tests run against a staging project
- [ ] Legal pages reviewed; contact for data requests published
- [ ] Monitoring/log drain enabled; Supabase backups enabled
