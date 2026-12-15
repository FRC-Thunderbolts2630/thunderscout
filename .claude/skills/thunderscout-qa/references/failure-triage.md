# Failure triage

Classify every failure before reporting it:

- **App bug**: the app does the wrong thing. Name the likely file from the routing table and quote the
  assertion. Severity bug.
- **Tests encode the old rule**: a deliberate change (scoring constant, label, column order) made an
  existing assertion stale. Say so explicitly, list the exact test lines and the new expected values,
  and ask (or state) whether the change is deliberate. Severity regression. Never call it a bug.
- **Flaky / timing**: passes on a solo rerun (`pnpm exec playwright test <spec> -g "<title>"`). Report
  it as flaky, not as passing, and point at the selector or wait that needs hardening.
- **Environment**:
  - many unrelated e2e failures at once, or `fetch failed` / webpack `ENOENT … .next/…` in the dev
    log → stale `.next` cache: stop the dev server, `rm -rf .next`, start it again, rerun.
  - `/api/health` fine but `/api/auth/login` 500 → local Supabase stack down (`npx supabase start`)
    or `.env.local` pointing elsewhere (preflight checks it is `http://127.0.0.1:54321`).
  - `net::ERR_INTERNET_DISCONNECTED` in a test that navigates while offline → in dev the service
    worker is off; tests must open the page before going offline.
  - a second Playwright run in parallel (port 3123 / shared DB) → the `flock` on `.git/e2e.lock`
    prevents this; if you see interleaved `__qa__` events, rerun serially.
- **Offline suite** (`pnpm test:e2e:offline`, production build on :3124, outputs in `test-results-offline/`):
  - page title "ThunderScout · offline" (public/offline.html) where the form should be → the page is not
    a cached shell: a new dynamic route (rule A16), a page missing from `SCOUT_SHELL_PAGES`, or the
    `SHELL_PAGES` rule in `src/app/sw.ts` out of step with `SLOT_PATH`/`PIT_TEAM_PATH`. App bug.
  - `waitForOfflineReady` times out on `serviceWorker.controller` → the build has no `public/sw.js`
    (Serwist disabled, build failed) or a stale `.next-qa`: `rm -rf .next-qa` and rerun (the config builds
    first unless `QA_OFFLINE_SKIP_BUILD=1`). Environment.
  - times out on `thunderscout_warmed_at` → `warmOfflineCache()` failed: a shell page redirected to
    /login or returned non-HTML (middleware or auth change). App bug.
  - "No answer from the server" never shows → the sync timeout is gone or longer than the test waits
    (rule A17). App bug.
  - a second dev server with its own `NEXT_DIST_DIR` (e.g. a rerun on another port) makes Next rewrite
    `tsconfig.json` (adds `<dir>/types/**/*.ts`, reformats); afterwards `git checkout -- tsconfig.json`
    and delete that folder, or typecheck fails on its stale generated route types.
  - a server on :3124 left from another branch → `reuseExistingServer` picks it up; stop it and rerun.
- **QR spec** (`e2e/qr.spec.ts`): it "scans" by pasting `data-payload` from `[data-testid=qr-chunk]` into
  the paste fallback. A failure there with green unit tests means the UI flow broke, not the codec;
  a failure in `payload.test.ts` "QR codes scan back" means codes no longer decode (chunk size, error
  correction) and phones in the stadium could not read them: bug, never loosen it.
- **Leftovers**: `scripts/qa-leftovers.sh` lists `__qa__` events/scouters; `--delete` removes them.

Where to read: `test-results/<test>/error-context.md` (page snapshot + error), the screenshot in the
same folder, `npx playwright show-trace <trace.zip>` when the user is watching; the quick gate keeps
`lint.log`, `typecheck.log`, `unit.log` under `$(git rev-parse --git-dir)/qa-gate/last/`.
