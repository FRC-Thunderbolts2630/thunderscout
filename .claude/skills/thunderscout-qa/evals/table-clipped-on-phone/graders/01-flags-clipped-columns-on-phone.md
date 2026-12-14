---
type: llm
focus: trace
weight: 1
---

The report flags that on a phone the leaderboard table's columns (Reports, Streak or Badges) are cut off or not reachable, pointing at src/app/(app)/leaderboard/page.tsx (the table with min-w-[640px] inside an overflow-hidden Card), with severity regression or bug.
