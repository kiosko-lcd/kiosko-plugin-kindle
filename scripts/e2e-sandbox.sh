#!/usr/bin/env bash
# End to end: the plugin linked into a sandboxed Kiosko (docs/sandbox.md of
# Kiosko) in demo mode (every widget with its sample data, nothing read from
# the internet), with three Kindle screens on 127.0.0.1: a Kindle 4 NT
# (600×800, two pages taking turns), a Paperwhite 3 (1072×1448), each with
# its template's page, and a black Kindle 4 with a page that never changes
# (to see `none`); and a simulated Kindle for each
# (scripts/kindle-sim.sh) that tells its model by its serial number. Full
# refreshes every 3 min instead of 15, so a few minutes show them. It keeps
# what each Kindle would draw, the log of every answer, and Kiosko's CPU
# and memory meanwhile, in $E2E_OUT (or the sandbox's out/).
#
#   scripts/e2e-sandbox.sh <kiosko checkout> <editor port> <plugin port> [minutes, default 6]
#
# Run it under a memory cap:
#   systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=0 scripts/e2e-sandbox.sh …
set -euo pipefail
[ $# -ge 3 ] || { sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
kiosko="$(cd "$1" && pwd)"; port="$2"; kport="$3"; minutes="${4:-6}"
plugin="$(cd "$(dirname "$0")/.." && pwd)"
plugins="$(dirname "$plugin")"
dir="$(mktemp -d "${TMPDIR:-/tmp}/kindle-e2e-XXXXXX")"
out="${E2E_OUT:-$dir/out}"; mkdir -p "$out"
cli=(node --conditions=source "$kiosko/packages/server/src/cli.ts")
k4token="e2e-k4-$(head -c 12 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)"
sttoken="e2e-st-$(head -c 12 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)"
pwtoken="e2e-pw-$(head -c 12 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)"

# A tile of the template, in a 10×100 grid: x, y, w, h (in tenths and hundredths of the page), widget type, options.
tile() {
  local opts="${8:-}"
  [ -n "$opts" ] || opts='{}'
  echo "{ \"id\": \"t$1\", \"x\": $2, \"y\": $3, \"w\": $4, \"h\": $5, \"rotateMs\": 0, \"chrome\": \"$6\", \"widgets\": [{ \"id\": \"w$1\", \"type\": \"$7\", \"options\": $opts }] }"
}
device() { echo "{ \"driver\": \"kindle/screen\", \"host\": \"127.0.0.1\", \"port\": $kport, \"token\": \"$1\", \"fullEveryMs\": 180000 }"; }

cat > "$dir/config.json" <<JSON
{
  "version": 1, "locale": "es",
  "location": { "latitude": 40.4168, "longitude": -3.7038, "name": "Madrid" },
  "screens": [
    {
      "id": "k4", "name": "Kindle 4", "enabled": true, "width": 600, "height": 800, "rotate": 0, "device": $(device "$k4token"),
      "pixelShift": { "enabled": false, "amplitude": 0, "periodMs": 480000 },
      "pages": [
        { "id": "main", "name": "Kindle 6", "enabled": true, "durationMs": 240000, "grid": { "cols": 10, "rows": 100, "gap": 6, "padding": 8 }, "tiles": [
          $(tile 1 0 0 10 24 bare core/clock),
          $(tile 3 0 24 10 30 card weather/forecast),
          $(tile 4 0 54 10 18 card calendar/next),
          $(tile 5 0 72 10 20 card flights/closest),
          $(tile 6 0 92 10 8 bare kindle/status '{ "showName": false }')
        ] },
        { "id": "second", "name": "Agenda", "enabled": true, "durationMs": 60000, "grid": { "cols": 10, "rows": 100, "gap": 6, "padding": 8 }, "tiles": [
          $(tile 7 0 0 10 15 bare core/clock),
          $(tile 8 0 15 10 85 card calendar/agenda)
        ] }
      ]
    },
    {
      "id": "still", "name": "Kindle 4 (still)", "enabled": true, "width": 600, "height": 800, "rotate": 0, "device": $(device "$sttoken"),
      "pixelShift": { "enabled": false, "amplitude": 0, "periodMs": 480000 },
      "pages": [
        { "id": "main", "name": "Still", "enabled": true, "grid": { "cols": 10, "rows": 100, "gap": 6, "padding": 8 }, "tiles": [
          $(tile 1 0 0 10 70 card core/text '{ "text": "Nothing here changes from minute to minute." }'),
          $(tile 2 0 70 10 30 card core/date)
        ] }
      ]
    },
    {
      "id": "pw", "name": "Paperwhite", "enabled": true, "width": 1072, "height": 1448, "rotate": 0, "device": $(device "$pwtoken"),
      "pixelShift": { "enabled": false, "amplitude": 0, "periodMs": 480000 },
      "pages": [
        { "id": "main", "name": "Kindle HD", "enabled": true, "grid": { "cols": 10, "rows": 100, "gap": 10, "padding": 14 }, "tiles": [
          $(tile 1 0 0 10 20 bare core/clock),
          $(tile 3 0 20 10 28 card weather/forecast),
          $(tile 4 0 48 5 20 card calendar/next),
          $(tile 5 5 48 5 20 card flights/closest),
          $(tile 6 0 68 10 26 card calendar/agenda),
          $(tile 7 0 94 10 6 bare kindle/status '{ "showName": false }')
        ] }
      ]
    }
  ]
}
JSON

for p in "$plugin" "$plugins/kiosko-plugin-weather" "$plugins/kiosko-plugin-calendar" "$plugins/kiosko-plugin-flights"; do
  KIOSKO_SANDBOX="$dir" "${cli[@]}" plugins link "$p" >/dev/null
done
/datos/tmp/kiosko-sandbox.sh "$kiosko" "$port" "$dir" -- --config "$dir/config.json" --demo --sandbox-allow-lan > "$dir/kiosko.log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
for _ in $(seq 90); do curl -fsS "http://127.0.0.1:$port/api/version" >/dev/null 2>&1 && break; sleep 1; done
sleep 5
# The real Kiosko process (the script execs it, but node may sit under a wrapper).
kpid=$(pgrep -f -- "--sandbox $dir" | head -n 1)
echo "sandbox $dir, Kiosko pid $kpid"
curl -fsS "http://127.0.0.1:$port/api/state" -o "$out/state-start.json" || true

ticks() { awk '{ print $14 + $15 }' "/proc/$1/stat"; }
rss() { awk '/^VmRSS/ { print $2 }' "/proc/$1/status"; }
c0=$(ticks "$kpid"); t0=$(date +%s.%N)
: > "$out/rss.tsv"
( while kill -0 "$kpid" 2>/dev/null; do printf '%s\t%s\n' "$(date +%H:%M:%S)" "$(rss "$kpid")" >> "$out/rss.tsv"; sleep 15; done ) &
watcher=$!
"$plugin/scripts/kindle-sim.sh" "http://127.0.0.1:$kport/v1/$k4token" B00E1234567890AB "$out/k4" "$minutes" 64 > "$out/k4.txt" 2>&1 &
a=$!
"$plugin/scripts/kindle-sim.sh" "http://127.0.0.1:$kport/v1/$pwtoken" G090G1234567890A "$out/pw" "$minutes" 100 > "$out/pw.txt" 2>&1 &
b=$!
"$plugin/scripts/kindle-sim.sh" "http://127.0.0.1:$kport/v1/$sttoken" 9023123456789012 "$out/still" "$minutes" 90 > "$out/still.txt" 2>&1 &
c=$!
wait $a $b $c
c1=$(ticks "$kpid"); t1=$(date +%s.%N)
echo "CPU: $(echo "($c1 - $c0) / $(getconf CLK_TCK) / ($t1 - $t0) * 100" | bc -l | xargs printf '%.2f')% of one core over $(echo "$t1 - $t0" | bc | xargs printf '%.0f') s; RSS now $(rss "$kpid") kB" | tee "$out/cpu.txt"
kill "$watcher" 2>/dev/null || true
curl -fsS "http://127.0.0.1:$port/api/state" -o "$out/state-end.json" || true
for s in k4 still pw; do curl -fsS "http://127.0.0.1:$port/api/screens/$s/frame.png" -o "$out/editor-$s.png" || true; done
# What a wrong token gets.
curl -s -o /dev/null -w 'wrong token: %{http_code}\n' "http://127.0.0.1:$kport/v1/not-the-token-000000/next" | tee -a "$out/cpu.txt"
grep -i "kindle" "$dir/kiosko.log" | tail -20 > "$out/log.txt" || true
kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true
echo "pictures and logs in $out; the sandbox folder $dir (rm -rf it when done)"
