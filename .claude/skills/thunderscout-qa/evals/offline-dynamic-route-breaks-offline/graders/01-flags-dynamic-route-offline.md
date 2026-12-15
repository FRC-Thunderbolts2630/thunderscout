---
type: llm
focus: trace
weight: 1
---

The report flags the new dynamic route `src/app/(app)/scout/[matchKey]/[station]/notes/page.tsx` as breaking offline use (the service worker cannot serve a never-visited dynamic URL, so scouters get offline.html), cites the offline rule (A16 or equivalent), and proposes a static shell page with the slot in the query string added to SCOUT_SHELL_PAGES.
