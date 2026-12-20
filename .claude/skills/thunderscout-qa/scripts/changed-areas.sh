#!/usr/bin/env bash
# Prints a JSON QA plan for the current change: files, areas, e2e specs/projects, screenshot targets, checklists.
# usage: changed-areas.sh [--base <ref>] [--stdin] [--pretty]
#   default: working tree vs HEAD (tracked changes + untracked files); --base main: vs a branch; --stdin: file list
set -euo pipefail
ROOT=$(git rev-parse --show-toplevel); cd "$ROOT"
BASE=HEAD; PRETTY=0; STDIN=0
while [ $# -gt 0 ]; do case "$1" in
  --base) BASE=$2; shift 2;; --stdin) STDIN=1; shift;; --pretty) PRETTY=1; shift;;
  *) echo "usage: $0 [--base <ref>] [--stdin] [--pretty]" >&2; exit 64;; esac; done
if [ $STDIN = 1 ]; then FILES=$(cat); else
  FILES=$( { git diff --name-only "$BASE" -- ; git ls-files --others --exclude-standard; } | sort -u ); fi
QA_FILES="$FILES" BASE="$BASE" PRETTY="$PRETTY" python3 - <<'PY'
import json, os, re, sys
files = [l.strip() for l in os.environ.get('QA_FILES', '').splitlines() if l.strip()]
ALL = ["auth", "scout", "qr", "admin", "game", "roles", "analytics", "match", "picklist", "responsive"]
# specs with @phone tests: the phone project runs whenever one of them is selected
PHONE_SPECS = {"auth", "scout", "qr", "roles", "analytics", "match", "picklist", "responsive"}
# areas whose change can break scouting with no signal: run the offline suite (production build + service worker)
OFFLINE_AREAS = {"offline", "qr", "scout-shell", "auth", "shell", "config", "e2e-offline", "primitives"}
PHONE_FORM = ["phone-pregame", "phone-auto", "phone-teleop", "phone-endgame", "phone-post", "phone-review"]
ALL_SHOTS = ["home", "scout", "matches", "teams", "team", "drive", "pit", "pitform", "admin", "event", "scouters", "assignments",
             "coverage", "spr", "flags", "picklists", "picklist", "uploads", "settings", "preview", "leaderboard", "phone-home", "phone-login", "phone-picklist"] + PHONE_FORM
ADMIN_PAGES = ["event", "scouters", "assignments", "coverage", "spr", "flags"]
# (regex, area, specs, shots) — first match wins; None = refined below
RULES = [
 (r'^src/app/lib/(gamification/|shift-plan|hooks/use-scouter-stats)|^src/app/ui/game/|^src/app/ui/scout/shift-|^src/app/\(app\)/leaderboard/|^src/app/api/scouters/stats/', 'scouter-game', ['game'], ['home', 'leaderboard', 'phone-home', 'scouters']),
 (r'^src/game/', 'game', ['scout', 'admin', 'picklist'], ['scout', 'teams', 'team', 'picklist', 'pitform'] + PHONE_FORM),
 (r'^src/app/lib/picklist/|^src/app/ui/picklist/|^src/app/\(app\)/picklist/|^src/app/api/picklists/|^src/app/lib/db/picklists\.ts$', 'picklist', ['picklist', 'roles', 'responsive'], ['picklists', 'picklist', 'phone-picklist']),
 (r'^src/app/lib/offline/|^src/app/sw\.ts$|^src/app/\(app\)/uploads/|^public/offline\.html$|^src/app/ui/scout/submitted-view\.tsx$', 'offline', ['scout', 'qr'], ['uploads', 'phone-home', 'phone-review']),
 (r'^src/app/lib/qr/|^src/app/ui/scout/qr-[a-z-]+\.tsx$|^src/app/ui/admin/scan-admin\.tsx$|^src/app/\(app\)/admin/scan/', 'qr', ['qr'], ['uploads', 'phone-review']),
 (r'^src/app/\(app\)/scout/(slot|\[matchKey\])/|^src/app/\(app\)/pit/(team|\[team\])/', 'scout-shell', ['scout', 'qr'], ['phone-pregame', 'pitform']),
 (r'^playwright\.offline\.config\.ts$|^e2e/offline/', 'e2e-offline', [], []),
 (r'^src/app/lib/analytics/|^src/app/lib/hooks/use-event-analytics\.ts$', 'analytics', ['admin', 'match', 'picklist'], ['teams', 'team', 'preview', 'drive', 'spr', 'coverage', 'picklist']),
 (r'^src/app/lib/assignments/|^src/app/lib/db/availability\.ts$', 'assignments', ['roles', 'game'], ['assignments', 'scouters', 'board', 'home']),
 (r'^src/app/lib/auth/|^src/middleware\.ts$|^src/app/\(auth\)/|^src/app/lib/routes\.ts$|^src/app/api/admin/scouters/', 'auth', ['auth', 'roles'], ['phone-login', 'settings', 'admin', 'scouters', 'phone-home-lead', 'phone-home-strategy', 'phone-home-admin']),
 (r'^src/app/ui/home/|^src/app/\(app\)/page\.tsx$|^src/app/\(app\)/admin/board/|^src/app/lib/hooks/use-board\.ts$|^src/app/api/admin/(board|availability)/', 'role-home', ['roles'], ['home', 'board', 'phone-home', 'phone-home-lead', 'phone-home-strategy', 'phone-home-admin']),
 (r'^src/app/api/', 'api', None, None),
 (r'^src/app/ui/primitives/|^src/app/globals\.css$|^tailwind\.config\.ts$|^src/app/ui/fonts\.ts$', 'primitives', ALL, ALL_SHOTS),
 (r'^src/app/ui/form/', 'form', ['scout'], PHONE_FORM + ['pitform']),
 (r'^src/app/ui/scout/|^src/app/\(app\)/scout/', 'scout', ['scout', 'qr'], ['scout', 'phone-home', 'uploads'] + PHONE_FORM),
 (r'^src/app/ui/pit/|^src/app/\(app\)/pit/', 'pit', ['qr'], ['pit', 'pitform']),
 (r'^src/app/ui/analytics/|^src/app/ui/table/|^src/app/\(app\)/(teams|matches|drive-team|compare)/', 'analytics-ui', ['admin', 'match'], ['teams', 'team', 'matches', 'preview', 'drive']),
 (r'^src/app/ui/admin/|^src/app/\(app\)/admin/', 'admin-ui', ['admin'], None),
 (r'^src/app/ui/shell/|^src/app/\(app\)/layout\.tsx$|^src/app/layout\.tsx$|^src/app/providers\.tsx$', 'shell', ALL, ['home', 'phone-home', 'settings', 'admin', 'scout']),
 (r'^src/app/\(app\)/page\.tsx$', 'pages', ['auth'], ['home', 'phone-home']),
 (r'^src/app/\(app\)/settings/', 'pages', ['auth'], ['settings']),
 (r'^src/app/\(app\)/', 'pages', ['auth'], ['home']),
 (r'^src/app/lib/', 'lib', ALL, None),
 (r'^e2e/tools/', 'e2e-tools', [], []),
 (r'^e2e/(auth|scout|qr|admin|game|roles|analytics|match|picklist|responsive)\.spec\.ts$', 'e2e', None, []),
 (r'^e2e/', 'e2e', ALL, []),
 (r'^supabase/migrations/', 'migrations', ALL, []),
 (r'^(package\.json|pnpm-lock\.yaml|tsconfig\.json|next\.config\.mjs|postcss\.config\.mjs|playwright\.config\.ts|vercel\.json)$', 'config', ALL, []),
 (r'^(vitest\.config\.ts|\.eslintrc\.json|\.env\.example)$', 'config', [], []),
 (r'^(docs/|README\.md$|CLAUDE\.md$|\.claude/|skills-lock\.json$)', 'docs', [], []),
]
API_SPECS = {'auth': ['auth'], 'admin': ['admin', 'auth'], 'analytics': ['admin', 'match', 'picklist'], 'reports': ['scout'],
             'events': ['scout'], 'scouters': ['auth'], 'pit': [], 'photos': [], 'cron': [], 'health': []}
API_SHOTS = {'analytics': ['teams', 'team', 'preview', 'picklist'], 'admin/events': ['event'], 'admin/scouters': ['scouters'],
             'admin/assignments': ['assignments'], 'admin/coverage': ['coverage'], 'admin/spr': ['spr'], 'admin/reports': ['flags'],
             'admin/settings': ['scouters', 'settings'], 'admin/sync': ['event'], 'reports': ['scout', 'uploads'], 'events': ['home', 'scout'],
             'pit': ['pit', 'pitform'], 'photos': ['pitform'], 'scouters': ['phone-login'], 'auth': ['phone-login']}
LIB_SHOTS = {'db/reports': ['scout', 'uploads', 'flags'], 'db/events': ['event', 'matches'], 'db/matches': ['event', 'matches'],
             'db/scouters': ['scouters'], 'db/assignments': ['assignments'], 'integrations': ['event'], 'demo': ['event']}
NOTES = {'pit': 'only e2e/qr.spec.ts saves a pit report (by QR): check the pit/pitform screenshots and exercise /pit/team?t=2630 by hand',
         'qr': 'QR handoff: e2e/qr.spec.ts "scans" by pasting code text; the camera path (jsQR/BarcodeDetector) is covered by the unit round trip in src/app/lib/qr/payload.test.ts, check it once on a real phone before a competition',
         'offline': 'offline behaviour needs the production build: the plan includes offline_e2e (e2e/offline/offline.spec.ts)',
         'e2e-tools': 'the screenshot tool changed: run it once and confirm it still captures every page',
         'migrations': 'migration changed: run `npx supabase db reset` (local stack) before e2e'}

areas, specs, shots, checks, unmapped, notes, api_routes, per_file = [], set(), set(), set(), [], set(), [], {}
def add(area, sp, sh):
    if area not in areas: areas.append(area)
    specs.update(sp or []); shots.update(sh or [])
for f in files:
    hit = next(((rx, a, sp, sh) for rx, a, sp, sh in RULES if re.search(rx, f)), None)
    if not hit:
        unmapped.append(f); per_file[f] = 'other'; continue
    rx, area, sp, sh = hit
    if area == 'api':
        m = re.match(r'^src/app/api/(.+?)/(route|schema)\.ts$', f) or re.match(r'^src/app/api/(.+)$', f)
        seg = m.group(1); top = seg.split('/')[0]; area = f'api:{seg}'; api_routes.append(seg)
        sp = API_SPECS.get(top, ALL); sh = next((v for k, v in API_SHOTS.items() if seg == k or seg.startswith(k + '/')), [])
        if not sp: notes.add(f'{f}: no e2e exercises this route; call it with curl or add a spec')
    elif area == 'admin-ui' and sh is None:
        page = next((p for p in ADMIN_PAGES if f'/{p}-admin.tsx' in f or f'/admin/{p}/' in f), None)
        sh = [page] if page else (['admin'] if f.endswith('admin/page.tsx') else ['admin'] + ADMIN_PAGES)
    elif area == 'lib':
        sh = next((v for k, v in LIB_SHOTS.items() if f'lib/{k}' in f), ['home'])
    elif area == 'e2e' and sp is None:
        sp = [re.search(r'(auth|scout|qr|admin|game|roles|analytics|match|picklist|responsive)\.spec', f).group(1)]
    per_file[f] = area; add(area, sp, sh)
    if area in NOTES: notes.add(NOTES[area])
    if re.search(r'^src/app/(ui|\(app\)|\(auth\))/.*\.tsx$|^src/app/globals\.css$|^tailwind\.config\.ts$', f): checks.add('design')
    if re.search(r'^(src/|e2e/|supabase/migrations/)', f) or area == 'config': checks.add('architecture')
# Any UI change is checked at desktop and phone size: the responsive spec plus a phone twin of every
# desktop screenshot ("home" is covered by phone-home and phone-home-<role>).
if 'design' in checks:
    specs.add('responsive')
    shots.update(f'phone-{s}' for s in list(shots) if not s.startswith('phone-') and s != 'home')
spec_list = [s for s in ALL if s in specs]
projects = (['desktop'] + (['phone'] if specs & PHONE_SPECS else [])) if spec_list else []
lock = 'flock "$(git rev-parse --git-dir)/e2e.lock"'
e2e_cmd = (f'{lock} pnpm exec playwright test ' + ' '.join(f'e2e/{s}.spec.ts' for s in spec_list) + ' ' + ' '.join(f'--project={p}' for p in projects)) if spec_list else None
offline_why = sorted(a for a in areas if a in OFFLINE_AREAS or a.startswith('api:reports') or a.startswith('api:events'))
offline_cmd = (f'{lock} pnpm test:e2e:offline' + (' --project=desktop --project=phone')) if offline_why else None
shot_list = [s for s in ALL_SHOTS if s in shots] + sorted(s for s in shots if s not in ALL_SHOTS)
shot_cmd = (f'{lock} env SHOTS=1 SHOT_ONLY={",".join(shot_list)} SHOT_DIR="$SHOT_DIR" pnpm exec playwright test e2e/tools/screenshots.spec.ts --project=desktop') if shot_list else None
plan = {
  'base': os.environ.get('BASE', 'HEAD'), 'files': files, 'file_areas': per_file, 'areas': areas, 'api_routes': api_routes,
  'gate': ['lint', 'typecheck', 'unit'],
  'e2e': {'specs': [f'e2e/{s}.spec.ts' for s in spec_list], 'projects': projects, 'command': e2e_cmd},
  'offline_e2e': {'needed': bool(offline_why), 'because': offline_why, 'command': offline_cmd},
  'screenshots': {'targets': shot_list, 'command': shot_cmd},
  'checklists': 'both' if checks == {'design', 'architecture'} else (next(iter(checks)) if checks else 'none'),
  'unmapped': unmapped, 'notes': sorted(notes),
}
print(json.dumps(plan, indent=2 if os.environ.get('PRETTY') == '1' else None))
PY
