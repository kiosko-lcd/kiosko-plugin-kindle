#!/bin/sh
# A simulated Kindle: what the real client will do (docs/protocol.md), with
# curl instead of the Kindle's wget and files instead of `eips`. It asks for
# `next`, reads `refresh`, downloads the picture only when it changed, keeps
# every picture it would draw and logs each answer, then sleeps as told
# (minus the time it took), for a number of minutes.
#
#   scripts/kindle-sim.sh <base URL: http://host:port/v1/<token>> <serial or device code> <out dir> [minutes, default 6] [battery, default 100]
#
# The log (<out>/requests.tsv): local time, refresh, reason, etag, bytes,
# x, y, w, h, sleep, model.
set -eu
[ $# -ge 3 ] || { sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
base="$1"; serial="$2"; out="$3"; minutes="${4:-6}"; battery="${5:-100}"
mkdir -p "$out"
log="$out/requests.tsv"
printf 'time\trefresh\treason\tetag\tbytes\tx\ty\tw\th\tsleep\tmodel\n' > "$log"
have=""
end=$(( $(date +%s) + minutes * 60 ))
n=0
val() { printf '%s\n' "$answer" | sed -n "s/^$1=//p" | head -n 1; }
while [ "$(date +%s)" -lt "$end" ]; do
  t0=$(date +%s)
  n=$((n + 1))
  if ! answer=$(curl -fsS --max-time 15 "$base/next?model=$serial&have=$have&battery=$battery&charging=1&client=sim-0.1.0"); then
    echo "request failed; trying again in 30 s" >&2
    sleep 30
    continue
  fi
  refresh=$(val refresh); sleep_s=$(val sleep); etag=$(val etag); image=$(val image)
  case "$refresh" in
    partial|full)
      # A real Kindle: eips -g <file> (partial) or eips -f -g <file> (full).
      curl -fsS --max-time 30 -o "$out/$(printf '%03d' "$n")-$refresh.png" "$base/$image"
      have="$etag" ;;
  esac
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$(date +%H:%M:%S)" "$refresh" "$(val reason)" "$etag" "$(val bytes)" "$(val x)" "$(val y)" "$(val w)" "$(val h)" "$sleep_s" "$(val model)" >> "$log"
  # Sleep what it was told, minus what downloading and drawing took.
  left=$(( ${sleep_s:-60} - ($(date +%s) - t0) ))
  [ "$left" -gt 0 ] && sleep "$left"
done
echo "$n requests; log in $log"
