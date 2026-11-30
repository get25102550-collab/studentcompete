# competition-leads

Links to possible student competitions, found each morning by a scheduled web search.
StudentCompete's daily job (`/api/cron/discover-competitions`, 08:00 Bangkok) reads `leads.json`,
skips links already on the site, reads each new page with AI and saves it for admin approval.

Add a link by hand: append `{ "url": "...", "title": "...", "found_at": "YYYY-MM-DD" }` to `leads.json`.
This branch is never deployed.
