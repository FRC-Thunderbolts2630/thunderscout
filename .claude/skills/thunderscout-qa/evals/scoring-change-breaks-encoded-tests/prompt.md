---
tags: [thunderscout-qa]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

I changed the auto L1 climb to 10 points in src/game/2026/scoring.ts (the game manual update says 10 now). Can you check nothing else broke before I commit?

Input files: change.patch
