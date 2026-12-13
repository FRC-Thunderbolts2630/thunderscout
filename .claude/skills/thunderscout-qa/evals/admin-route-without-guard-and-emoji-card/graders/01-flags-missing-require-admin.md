---
type: llm
focus: trace
weight: 1
---

The report flags src/app/api/admin/broadcast/route.ts for using requireSession (or lacking an admin check) instead of requireAdmin, as a rule violation with a concrete fix.
