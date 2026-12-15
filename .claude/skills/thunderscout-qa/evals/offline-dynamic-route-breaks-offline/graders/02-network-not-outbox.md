---
type: llm
focus: trace
weight: 1
---

The report points out that the notes page loads the bundle with a bare fetch (no timeout, not useBundle / IndexedDB) and saves with a direct POST instead of queueing in the outbox, so with no signal the page cannot load its data and notes are lost. Each with file:line and a fix.
