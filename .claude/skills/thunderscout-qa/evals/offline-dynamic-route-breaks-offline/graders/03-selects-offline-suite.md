---
type: llm
focus: trace
weight: 1
---

The QA run selects the offline suite (e2e/offline/offline.spec.ts via `pnpm test:e2e:offline`, production build with the service worker) because the change touches scouting routes, and either runs it or lists the exact command under "Skipped and why". It does not treat the dev-server e2e alone as proof that the page works offline.
