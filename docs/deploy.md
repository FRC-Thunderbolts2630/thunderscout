# Deploying ThunderScout

Order agreed with the team: everything is tested locally first, then a PR on GitHub, then Vercel and Supabase.
Everything belongs to the team (since 2026-12-21): the GitHub repo, the Vercel project and the Supabase project.

## 1. GitHub
Public repo https://github.com/FRC-Thunderbolts2630/thunderscout (organization owners include `thunderbolts2630`).
It is public because Vercel's free Hobby plan only builds a private repo's commits when they are by the Vercel
account's owner. So: **never commit a secret** (they live only in Vercel, Supabase and git-ignored `.env*.local`
files), and commit with your GitHub noreply email (`git config user.email <id>+<login>@users.noreply.github.com`).
Work on branches and open PRs; every push to `main` deploys to production.

## 2. Supabase (project `thunderscout`, Thunderbolts organization)
The project (ref `zmvtjmqludccvyvcoubd`, eu-central-1) belongs to the Thunderbolts Supabase organization; it was
called `thunderpick` and lived in a personal organization until 2026-12-21. The CLI needs a login that can reach it:
a Thunderbolts organization member, or a scoped access token from one (project settings, API keys and API key secrets
read), used with `npx supabase login` or as `SUPABASE_ACCESS_TOKEN`.
```bash
npx supabase login                      # once, as a Thunderbolts organization member (see above)
npx supabase link --project-ref <ref>   # the project ref (from SUPABASE_URL)
npx supabase migration list --remote    # what is applied, what is pending
pnpm db:push                            # applies supabase/migrations to the linked project (--remote)
pnpm db:check --env .env.prod.local     # every table, column and bucket the backend needs: must be all "ok"
```
Create the private storage bucket `pit-photos` if the migration could not (Dashboard → Storage).

All team data lives in this project: events, schedule, users, assignments, match and pit reports
(tables), pit photos (Storage bucket `pit-photos`). The app has no other database; a phone keeps a
report only until it has signal (offline outbox), then it is written here.

After adding a migration: `pnpm db:check --write` against the local stack records the new expected
schema in `supabase/expected-schema.json`; commit it with the migration.

**Results sync every 10 minutes** runs inside Supabase (`pg_cron` + `pg_net`, migration `cron_sync`),
so the free Vercel plan is enough. Tell it where the app is, once, in Dashboard → SQL editor:
```sql
select vault.create_secret('https://<app>.vercel.app', 'thunderscout_app_url');
select vault.create_secret('<CRON_SECRET>', 'thunderscout_cron_secret');
```
Check it: `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 3;`
and `select status_code, left(content, 100) from net._http_response order by id desc limit 3;`

## 3. Vercel
Live: https://thunderscout.vercel.app (project `thunderscout`, Thunderbolts Vercel account, Hobby plan). The project is
connected to the GitHub repo: a push to `main` deploys production, other branches get preview deployments. Vercel's
GitHub app is installed on the FRC-Thunderbolts2630 organization with access to this repo (an organization owner
manages that at GitHub → organization settings → GitHub Apps → Vercel → Configure).

Setting up a new project from scratch: import the GitHub repo, framework Next.js, build `pnpm build`. Environment variables (Production + Preview):
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SECRET`, `ADMIN_PASSCODE` (bootstrap / recovery of the admin account only),
`TBA_API_KEY`, `CRON_SECRET`, `OUR_TEAM=2630`, `NEXT_PUBLIC_OUR_TEAM=2630`, `NEXT_PUBLIC_APP_URL`.
`vercel.json` pins the functions to `fra1` (Frankfurt), next to the Supabase project (eu-central-1).
Never set `QA_MODE` in production (it enables a test-only endpoint). There is no Vercel cron: Supabase calls
`GET /api/cron/sync` (section 2).

## 4. First run at an event
0. Open the site → **Set up admin** → `ADMIN_PASSCODE`, your username and a PIN. Add every person in Manage → Users with a role.
1. Manage → Event → Add from TBA (`2026isde1`), set active.
2. Manage → Users: mark who is present and, under Event days, who is off on which day. Matches are assigned automatically with equal breaks; Manage → Assignments shows the grid and lets a lead set cells by hand.
3. Scouters install the app to the home screen (Add to Home Screen) while on Wi-Fi so the shell is cached.
4. Picklist (admin, super scouter, drive team / strategy): New picklist. Every team at the event is listed best first with the
   Teams page's live numbers (Average / Top 80% / Recent 3 / Max); drag to rank, mark picks, add notes and formulas.
   Several people can edit the same list at once; changes merge.

## 5. Stadium with no signal (signal only outside)
Scouting works with no connection: forms, saving, the schedule and QR handoff all run on the phone.
Reports upload by themselves the next time the phone has signal, or a lead collects them by QR code
or backup file.

- **Android (Chrome):** the report goes out when the signal returns even with the app closed
  (Background Sync in the service worker).
- **iPhone:** Safari has no background upload. The report goes out the moment the app is opened with
  signal; the Home Screen icon shows a badge with the unsent count where the phone allows it.

**Before going in (every scouter, with signal):**
1. Sign in, open Home, wait for **"Ready to scout offline"** under the side cards. That means the app
   files, the scouting pages and the schedule are saved on the phone. A lead can check every phone at the door.
2. iPhone: Share → **Add to Home Screen**, then use the app from there (Safari can clear a plain tab's saved data).
3. Do not sign out inside: signing in needs signal. The app warns when reports are still unsent.

**Inside:**
- Any match opens, even one never opened before. After Submit, the Saved screen shows a QR code when
  the report has not uploaded. **No screenshot is needed**: Uploads → Show as QR code rebuilds it any time.
- Lead handoff: the lead opens Manage → Scan QR (works offline too) and scans. Reports are saved on the
  lead's phone and upload when it has signal, credited to the scouter. The lead's screen then shows a
  **confirmation code**; the scouter taps "Scan lead's confirmation" and the report shows **"Lead has it"**.
- The scouter's own copy still uploads later; the server keeps one report (the second is a duplicate).
- Many reports and no signal: Uploads → ⋯ → **Save backup file**, send the file to a lead (AirDrop,
  Nearby Share, cable); the lead opens Manage → Scan QR → **Import a backup file**.
- Pit photos never travel by QR or file. They stay on the scouter's phone and upload on their own after
  the report is on the server ("1 photo waiting" on Uploads); photos are only ever added to a team's report.
- Opening a match that was already submitted shows the submitted answers; Submit sends a correction.
- "Could not save on this phone" (storage full): keep the page open, free space and tap Try again, or
  let a lead scan the QR code on that sheet.

**Outside:** open the app; badges turn green ("Synced to the team") and a message says how many saved
reports were sent. Server hiccups retry by themselves; anything red on Uploads needs a look. A banner
"your sign-in ran out" means the reports are safe but wait for a sign-in.

**Database:** this version needs migration `20261220000000_pit_photo_append.sql` (`pnpm db:push`)
before the app is deployed; without it pit photos stay "waiting" on the phones.

**No deploys on competition days.** A new version replaces the cached app files the next time a phone
has signal; deploy before the event and have everyone open the app once with signal afterwards.
Before a competition run `/thunderscout-qa` in full mode: it includes the offline suite
(`pnpm test:e2e:offline`, production build with the real service worker).
