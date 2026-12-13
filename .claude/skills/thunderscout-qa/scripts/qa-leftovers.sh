#!/usr/bin/env bash
# Lists (or with --delete removes) __qa__ events and scouters left by an aborted run.
set -u
port=${QA_PORT:-3123}
base="http://localhost:$port"
jar=$(mktemp)
curl -s -c "$jar" -o /dev/null -X POST "$base/api/auth/session" -H 'content-type: application/json' \
  -d "{\"passcode\":\"${TEAM_PASSCODE:-2630}\",\"scouterName\":\"__qa__ janitor\",\"deviceId\":\"$(cat /proc/sys/kernel/random/uuid)\"}"
curl -s -b "$jar" -c "$jar" -o /dev/null -X POST "$base/api/auth/elevate" -H 'content-type: application/json' -d "{\"passcode\":\"${ADMIN_PASSCODE:-thunder-admin}\"}"
events=$(curl -s -b "$jar" "$base/api/admin/events" | python3 -c 'import sys,json; d=json.load(sys.stdin); print("\n".join(f"{e[\"id\"]} {e[\"key\"]}" for e in d.get("events",[]) if e["key"].startswith("__qa__") or e["name"].startswith("__qa__")))')
scouters=$(curl -s -b "$jar" "$base/api/admin/scouters" | python3 -c 'import sys,json; d=json.load(sys.stdin); print("\n".join(f"{s[\"id\"]} {s[\"name\"]}" for s in d.get("scouters",[]) if s["name"].startswith("__qa__") and s["name"]!="__qa__ janitor"))')
[ -z "$events$scouters" ] && { echo "no QA leftovers"; rm -f "$jar"; exit 0; }
echo "QA leftovers:"; echo "$events" | sed 's/^/  event   /'; echo "$scouters" | sed 's/^/  scouter /'
if [ "${1:-}" = "--delete" ]; then
  echo "$events" | awk '{print $1}' | grep -E '^[0-9]+$' | while read -r id; do curl -s -b "$jar" -o /dev/null -X DELETE "$base/api/admin/events/$id"; done
  echo "$scouters" | awk '{print $1}' | grep -E '^[0-9]+$' | while read -r id; do curl -s -b "$jar" -o /dev/null -X DELETE "$base/api/admin/scouters/$id"; done
  echo "deleted"
fi
rm -f "$jar"
