# Design rules (ThunderPick conventions + the ui-ux-pro-max items that apply)

Why: ThunderScout must look like ThunderPick because the picklist will move into this repo and the
team sees one product. Scouters use phones at a noisy venue, often one-handed, so touch targets,
contrast and offline-safe interactions are not polish, they are the job.

| # | Rule | Check | Baseline (do not re-report) |
|---|---|---|---|
| D1 | Colours only via tokens: `bg`, `surface`, `surface-2/3`, `line/…`, `fg`, `fg-muted`, `fg-subtle`, `brand`, `brand-strong`, `on-brand`, `danger`, `warn`, `info`; no raw Tailwind palette, no new hex | `grep -rnoE "\b(bg\|text\|border\|ring\|from\|to)-(gray\|slate\|zinc\|neutral\|stone\|red\|green\|blue\|yellow\|amber\|emerald\|indigo\|purple\|pink\|rose\|sky\|cyan\|teal\|lime\|orange)-[0-9]{2,3}\b" src/app --include=*.tsx`; `grep -rnE "#[0-9a-fA-F]{6}" src/app --include=*.tsx` | accepted: `violet-300/400` (picked/violet accent), `emerald-300/700` (brand gradient in logo/hero), hover hexes `#3ad571`/`#283246` (button.tsx, export link), heat-table row hexes `#121826`/`#101a14`, `text-red-400` in Field errors (pre-existing nit; new code uses `text-danger`) |
| D2 | Icons: `@heroicons/react/24/{outline,solid}` (or 20/solid in dense tables) only; no emoji anywhere in UI text, labels or the report | `grep -rnP "[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}]" src --include=*.tsx --include=*.ts`; `grep -rn "lucide\|react-icons\|@mui" src` | inline `<svg>` allowed only in `primitives/button.tsx` (Spinner), `primitives/logo.tsx`, `analytics/sparkline.tsx` |
| D3 | No native dialogs: `window.confirm/alert/prompt` → `useConfirm()` (bottom sheet on phones) / `useToast()` | `grep -rnE "window\.(confirm\|alert\|prompt)\(\|[^.a-zA-Z_]alert\(\|[^.a-zA-Z_]confirm\('" src --include=*.tsx` | empty |
| D4 | Dialogs, sheets, menus come from `primitives/dialog.tsx` and `menu.tsx`; no ad-hoc `fixed inset-0` overlays | `grep -rn "fixed inset-0" src/app --include=*.tsx \| grep -v primitives/` | empty |
| D5 | Touch targets ≥ 44 px on phone-facing screens (scout, form, pit, uploads, login, home, shell): `Button size="lg"` / `h-11`+ / `IconButton size="lg"`; `h-8`, `size="sm"` only on desktop-only admin/analytics pages | `grep -rnE "className=\"[^\"]*\bh-(5\|6\|7\|8)\b" src/app/ui/{scout,form,pit,shell} "src/app/(app)/"{scout,pit,uploads} "src/app/(auth)"` on `<button`/`<a`/`<Link` lines | pills and badges are not targets |
| D6 | `.focus-ring` on every custom interactive element (anything not using `Button`/`IconButton`/`TileLink`) | `grep -rnE "<(button\|a\|Link)\b[^>]*className=" src/app --include=*.tsx \| grep -v focus-ring` | baseline 12 hits (team-chip, sync-badge retry, sidebar, match-list-row, review rows…): report only new ones |
| D7 | Inputs via `Field`/`TextInput`/`SearchInput` (`h-11 rounded-xl`, 16px font on phones); a real `<label htmlFor>` or `aria-label`; placeholder is never the only label | for each `placeholder=` in the diff confirm a `label=`, `<Field label`, `aria-label` or `id`+`htmlFor` on the same control | all current uses have labels |
| D8 | Cards via `<Card>` / `CardLabel` / `TileLink`, status via `Pill`/`Tag`; no hand-rolled `rounded-2xl border border-line/[0.08] bg-surface` | `grep -rn "rounded-2xl border border-line" src/app --include=*.tsx \| grep -v primitives/card.tsx` | 17 pre-existing (layout wrappers): nit for new code |
| D9 | Every page uses `PageHeader` + `PageBody` (back link, title, status slot), `EmptyState` for empty, `SkeletonRows`/`SkeletonCards` for loading, `NoEvent` when there is no active event | `grep -L "PageHeader" "src/app/(app)/"**/page.tsx src/app/ui/admin/*.tsx` | page.tsx files that only render a component are fine |
| D10 | Decorative icons `aria-hidden="true"`; icon-only controls via `IconButton label=` (accessible name); state announced (`aria-checked`, `aria-current`, `aria-pressed`) | `grep -rnE "<[A-Z][A-Za-z]*Icon className=\"[^\"]*\" */>" src/app --include=*.tsx \| grep -v aria-hidden` | icons next to visible text inside `Button` are fine |
| D11 | Motion respects reduced motion (`motion-safe:` or the global reset); fixed bars use `pt-safe`/`pb-safe`; scroll content is never hidden under `FormBottomBar` or the tab bar (`pb-14 sm:pb-0`) | read the diff + `phone-*` screenshots | |
| D12 | `fg-subtle` never for essential text; colour never the only signal (pair with icon or text, e.g. `Pill dot` + label); numbers `tabular-nums` | read the diff | |
| D13 | Radius ladder: `rounded-2xl` cards/dialogs, `rounded-xl` inputs/menus/toasts, `rounded-lg` buttons, `rounded-full` pills; borders `line/[0.08]` cards, `/10` dialogs, `/12` inputs, `/[0.06]` rows | read the diff | |
| D14 | Copy: sentence case, no exclamation marks, no jargon on scouter screens; test ids only where a role/label selector cannot work; never rename `match-form`, `match-row`, `counter-total`, `outbox-item`, `sync-status`, `event-card`, `scouter-row` (used by e2e) | `git diff \| grep -E "^-.*data-testid"` | |

## ui-ux-pro-max pre-delivery items that transfer to this dark-only web PWA
No emoji as icons · one icon family · semantic tokens, no per-screen hardcoded colours · pressed feedback
(`active:scale-[0.98]`, hover states) · targets ≥ 44 px · clear disabled states (`disabled:opacity-50`) ·
labels, hints and inline errors kept after a failed submit · colour is never the only indicator ·
decorative icons hidden from assistive tech · icon controls have a name and announce state · reduced
motion supported · safe areas respected, nothing hidden behind fixed bars · verified at 390 px (the
`phone-*` shots) and at desktop width · contrast ≥ 4.5:1 on `surface` (`fg-muted` passes, `fg-subtle` does not).
Dropped as not applicable: light mode, Dynamic Type, native gestures, brand clear-space, auto-rotating content.
For a deeper check on a specific pattern: `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain ux`.

## Responsive (desktop and phone)
Check every touched page at both sizes; `e2e/responsive.spec.ts` automates the first three.
| # | Rule | How it is checked |
|---|---|---|
| R1 | The page never scrolls sideways at 390 px or 1600 px | responsive spec: `documentElement.scrollWidth <= innerWidth` |
| R2 | Wide content (tables, grids, chip rows) scrolls inside its own box (`overflow-x-auto`, sticky first column for tables) or reflows; nothing is clipped or cut off at the viewport edge | responsive spec: no visible element past the viewport unless inside a horizontal scroll/clip container; screenshots: no half-cut column or label |
| R3 | Controls on a phone are ≥ 40×40 px (aim for 44); inline links inside text are exempt | responsive spec (phone project) + D5 |
| R4 | Layout reflows by breakpoint, mobile first: one column on phones, 2–3 on `sm`/`lg`; no fixed pixel widths on containers | read the diff for `w-[…px]`/`min-w-[…]` without a scroll wrapper; compare desktop vs `phone-<name>` shots |
| R5 | Text ≥ 12 px on phones (`text-[11px]` only for table headers and captions), numbers `tabular-nums` | read the diff + phone shots |
| R6 | Nothing hidden under the bottom tab bar or `FormBottomBar`; dialogs become bottom sheets on phones | phone shots (scroll to the end) |
| R7 | The desktop shot uses the width: no phone column stretched to 1600 px, no wall of empty space | desktop shots |

## What to look for in each screenshot
Clipped or overlapping text · truncated table headers · empty state missing when there is no data ·
inconsistent card radius/border · buttons under 44 px on `phone-*` · the stepper or bottom bar covering
content · raw palette colours standing out against the dark tokens · emoji glyphs · a page that is
blank, stuck on a skeleton, or shows "This page is not part of your role" unexpectedly.
