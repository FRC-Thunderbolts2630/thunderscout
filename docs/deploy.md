# Deploying ThunderScout

Order agreed with the team: everything is tested locally first, then a PR on GitHub (user `amitnili`),
then Vercel and Supabase.

## 1. GitHub
```bash
gh repo create amitnili/thunderscout --private --source . --remote origin
git push -u origin main
```
Work on branches and open PRs; `main` is what Vercel deploys.

## 2. Supabase (same project as ThunderPick)
```bash
npx supabase login                      # once
npx supabase link --project-ref <ref>   # the ThunderPick project ref (from SUPABASE_URL)
pnpm db:push                            # applies supabase/migrations; picklists table is left untouched
```
Create the private storage bucket `pit-photos` if the migration could not (Dashboard → Storage).

## 3. Vercel
Import the GitHub repo, framework Next.js, build `pnpm build`. Environment variables (Production + Preview):
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SECRET`, `ADMIN_PASSCODE` (bootstrap / recovery of the admin account only),
`TBA_API_KEY`, `CRON_SECRET`, `OUR_TEAM=2630`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_PICKLIST_URL`.
`vercel.json` schedules `GET /api/cron/sync` every 10 minutes (Pro plan; on Hobby the manual Sync button is enough).

## 4. First run at an event
0. Open the site → **Set up admin** → `ADMIN_PASSCODE`, your username and a PIN. Add every person in Manage → Users with a role.
1. Manage → Event → Add from TBA (`2026isde1`), set active.
2. Manage → Users: mark who is present and, under Event days, who is off on which day. Matches are assigned automatically with equal breaks; Manage → Assignments shows the grid and lets a lead set cells by hand.
3. Scouters install the app to the home screen (Add to Home Screen) while on Wi-Fi so the shell is cached.
4. Admin → Export → Download CSV → ThunderPick.
