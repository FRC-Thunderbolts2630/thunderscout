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
- **Leftovers**: `scripts/qa-leftovers.sh` lists `__qa__` events/scouters; `--delete` removes them.

Where to read: `test-results/<test>/error-context.md` (page snapshot + error), the screenshot in the
same folder, `npx playwright show-trace <trace.zip>` when the user is watching; the quick gate keeps
`lint.log`, `typecheck.log`, `unit.log` under `$(git rev-parse --git-dir)/qa-gate/last/`.
