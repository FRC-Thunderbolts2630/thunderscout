#!/usr/bin/env bash
# Lists (or with --delete removes) __qa__ events and scouters left by an aborted run.
set -u
port=${QA_PORT:-3123}
base="http://localhost:$port"
jar=$(mktemp)
uuid=$(cat /proc/sys/kernel/random/uuid 2>/dev/null || python3 -c 'import uuid; print(uuid.uuid4())')
# Sign in as a throwaway QA admin through the bootstrap passcode (read from .env.local, never printed).
pass=${ADMIN_PASSCODE:-$(grep -E '^ADMIN_PASSCODE=' .env.local 2>/dev/null | cut -d= -f2-)}
curl -s -c "$jar" -o /dev/null -X POST "$base/api/auth/bootstrap" -H 'content-type: application/json' \
  -d "{\"passcode\":\"${pass:-thunder-admin}\",\"username\":\"__qa__.janitor\",\"name\":\"__qa__ janitor\",\"pin\":\"263026\",\"deviceId\":\"$uuid\"}" || { echo "qa-leftovers: dev server on :$port not reachable"; rm -f "$jar"; exit 0; }
list() { # kind url
  curl -s -b "$jar" "$base$2" | KIND="$1" python3 -c '
import sys, json, os
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
kind = os.environ["KIND"]
rows = d.get("events", []) if kind == "event" else d.get("scouters", [])
for r in rows:
    name = r.get("name", ""); key = r.get("key", "")
    if kind == "event" and (key.startswith("__qa__") or name.startswith("__qa__")):
        print(r["id"], key)
    if kind == "scouter" and name.startswith("__qa__") and name != "__qa__ janitor":
        print(r["id"], name)
'
}
events=$(list event /api/admin/events); scouters=$(list scouter /api/admin/scouters)
if [ -z "$events$scouters" ]; then echo "no QA leftovers"; rm -f "$jar"; exit 0; fi
echo "QA leftovers:"; [ -n "$events" ] && echo "$events" | sed 's/^/  event   /'; [ -n "$scouters" ] && echo "$scouters" | sed 's/^/  scouter /'
if [ "${1:-}" = "--delete" ]; then
  echo "$events" | awk '{print $1}' | grep -E '^[0-9]+$' | while read -r id; do curl -s -b "$jar" -o /dev/null -X DELETE "$base/api/admin/events/$id"; done
  echo "$scouters" | awk '{print $1}' | grep -E '^[0-9]+$' | while read -r id; do curl -s -b "$jar" -o /dev/null -X DELETE "$base/api/admin/scouters/$id"; done
  # the janitor account removes itself last
  curl -s -b "$jar" "$base/api/admin/scouters" | python3 -c 'import sys,json
try: print(*[r["id"] for r in json.load(sys.stdin).get("scouters",[]) if r.get("name")=="__qa__ janitor"])
except Exception: pass' | tr ' ' '\n' | grep -E '^[0-9]+$' | while read -r id; do curl -s -b "$jar" -o /dev/null -X DELETE "$base/api/admin/scouters/$id"; done
  echo "deleted"
fi
rm -f "$jar"
