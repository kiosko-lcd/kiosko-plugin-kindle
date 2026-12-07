# The Kindle protocol, version 1

What a Kindle client asks Kiosko, and what it gets back. Small on purpose: a
jailbroken Kindle 4 with busybox `wget`, `sed` and `eips` is enough. Plain
HTTP on the local network (a Kindle 4 can't do modern TLS); the screen's
token, in the path, keeps the rest of the network out.

The plugin is Kiosko's side. The client (a shell script on the Kindle) is a
separate piece of work; this page is what it has to follow.

## The address

```
http://<Kiosko's computer>:<port>/v1/<token>/
```

- **Port**: the screen's **Port** option (Connection → advanced), 7433 by
  default. Every Kindle screen may share it.
- **Token**: the screen's **Access token** (Connection), 16 to 64 letters,
  digits, `-` or `_`. Empty, the screen serves nothing and its status suggests
  one to paste. A new token shuts out a Kindle that had the old one.

The screen's status in Kiosko's editor shows the address with the token
cut short (`http://192.168.1.20:7433/v1/k7Jx…/next`); the token itself is in
the option.

## `GET /v1/<token>/next`

Asked every minute (or every **Asks every**). Query, all optional:

| Parameter | | |
|---|---|---|
| `have` | the `etag` of the picture it shows now | none after a start: it gets a full refresh |
| `model` | its serial number (`/proc/usid`) or just the device code | the plugin finds out the model (docs/models.md) |
| `fb` | its framebuffer's size, `600x800` | to find out the model when the code is unknown |
| `battery` | 0–100 | shown in Kiosko, and for the low-battery alert |
| `charging` | `1` or `0` | |
| `client` | its version, `[0-9A-Za-z._+-]{1,32}` | shown in Kiosko |

Anything that doesn't look right is ignored. The answer is `text/plain`,
one `key=value` a line; values are only letters, digits and `._/-`, so a
shell can read them with `sed`:

```
v=1
refresh=partial
reason=change
etag=c6cbd63c87d9e0448
image=frame/c6cbd63c87d9e0448.png
bytes=17338
format=png8
width=600
height=800
x=430
y=29
w=90
h=60
sleep=55
model=k4
```

| Key | |
|---|---|
| `v` | The protocol's version: 1. A client that gets another stops and says so. |
| `refresh` | `none`: draw nothing. `partial`: `eips -g <file>` (no flash). `full`: `eips -f -g <file>` (with a flash, clears ghosts). |
| `reason` | Why, for its log: `same` (unchanged), `unknown` (it didn't say what it shows, or Kiosko no longer has it), `change`, `big` (a big part changed: a new page), `every` (a full refresh was due), `hour` (on the hour), `waiting` (Kiosko has no picture yet). |
| `etag` | The picture's name: 16 hex digits and `8`, `4` or `c` (8-bit gray, 4-bit gray, colour). Send it back as `have`. |
| `image` | Where it is, from the same base: `GET /v1/<token>/frame/<etag>.png`. |
| `bytes` | Its size. |
| `format` | `png8` (grayscale, 8 bits), `png4` (grayscale, 4 bits) or `png24` (RGB, a Colorsoft chosen by hand). |
| `width`, `height` | Its size: the panel's own, upright. Drawn as it is, from the top left. |
| `x`, `y`, `w`, `h` | What changed since `have` (`partial`); the whole picture otherwise. Information: `eips` can't refresh a rectangle, FBInk can. |
| `sleep` | Seconds until the next request. Counted by Kiosko's clock, so the Kindle's own doesn't matter. |
| `model` | The profile it is served as (docs/models.md), or `unknown`. |

With `refresh=none` the rest is there too (the same `etag`), but there is
nothing to download. With `reason=waiting` there is no `etag`: ask again
after `sleep` (at most 10 s).

**When it asks.** `sleep` brings it to the start of the next minute plus a
few seconds (**Asks this long after the minute turns**, 5 s by default).
Kiosko paints the page a second after the minute turns, so the picture is
ready when the Kindle asks and the clock on it is the new minute's. A client
should sleep `sleep` minus what downloading and drawing took. If it asks off
its beat (it just started, or slept too long), it gets a picture painted
there and then, and a `sleep` that brings it back on the beat.

## `GET /v1/<token>/frame/<etag>.png`

The picture `next` named, as a PNG: grayscale of 8 bits by default (what
`eips -g` takes on every Kindle, kindle-dash's choice on a Kindle 4), 4 bits
if the screen asks for it, at the panel's size, upright, with nothing to
convert. Answers `ETag: "<etag>"`; with `If-None-Match` of the same, `304`.
The last three pictures are kept: an older one is `404` (ask `next` again).

`GET /v1/<token>/frame.png` is the latest picture, whatever it is: for a
look with a browser or `curl`, not for the client (it can change between
`next` and the download).

## Errors

| | |
|---|---|
| `401` `error=token` | No token, or not one of a Kindle screen. |
| `404` | Any other path. Only these three exist. |
| `405` | Anything but `GET` and `HEAD`. |
| `413`, `414` | A body, or an address over 512 characters. |
| `429` | More than 60 requests in a minute from one address, or 10 wrong tokens: wait `Retry-After` seconds. |

## Try it with curl

```sh
base=http://192.168.1.20:7433/v1/k7JxQ2mVw9…     # the screen's token in full
curl "$base/next?model=B00E1234567890AB&battery=87&charging=1&client=0.1.0"
curl -o page.png "$base/frame/59eaa51b2b44df768.png"
curl -i -H 'If-None-Match: "59eaa51b2b44df768"' "$base/frame/59eaa51b2b44df768.png"   # 304
curl "$base/next?have=59eaa51b2b44df768"            # refresh=none while nothing changed
```

## What the client does

A sketch, not the client (busybox `sh` and `wget`):

```sh
base="http://192.168.1.20:7433/v1/$TOKEN"
serial=$(cat /proc/usid)
have=""
while true; do
  start=$(date +%s)
  answer=$(wget -q -O - "$base/next?model=$serial&have=$have&battery=$(gasgauge-info -c | tr -dc 0-9)&charging=1&client=0.1.0") || { sleep 30; continue; }
  get() { printf '%s\n' "$answer" | sed -n "s/^$1=//p"; }
  [ "$(get v)" = 1 ] || { eips 0 0 "Kiosko: protocol $(get v)?"; exit 1; }
  case "$(get refresh)" in
    partial) wget -q -O /tmp/kiosko.png "$base/$(get image)" && eips -g /tmp/kiosko.png && have=$(get etag) ;;
    full)    wget -q -O /tmp/kiosko.png "$base/$(get image)" && eips -f -g /tmp/kiosko.png && have=$(get etag) ;;
  esac
  left=$(( $(get sleep) - ($(date +%s) - start) ))
  [ "$left" -gt 0 ] && sleep "$left"
done
```

`scripts/kindle-sim.sh` in this repository does the same with `curl` and
files instead of `eips`: the end-to-end test runs two of them.

What the real client will also need (another piece of work): keeping the
Kindle's own screensaver and sleep away while it runs (on the Kindle 4,
`lipc-set-prop com.lab126.powerd preventScreenSaver 1`), stopping the
framework's own drawing if it gets in the way, the battery from
`gasgauge-info` or `/sys`, coming back after Wi-Fi drops, and starting at
boot.

## Why it is like this

- **Text, not JSON.** A Kindle 4 has no JSON parser; `sed` reads `key=value`.
- **The whole picture every time.** `eips -g` draws a whole PNG; a partial
  refresh of it moves only the pixels that change, so unchanged parts don't
  flash or wear. Serving a crop would make the client place it (`-x`/`-y`,
  which a Kindle 4's `eips` doesn't have) for a few KB saved: a page is 15–45
  KB. The rectangle is there for a client that can use it (FBInk).
- **Pictures named by their content.** The `etag` is a hash of the pixels, so
  the same page gives the same name even after Kiosko restarts, and `have`
  tells exactly what the Kindle shows: what changed is measured against that,
  not against what Kiosko sent last.
- **Kiosko's clock.** The Kindle is told how long to sleep, not at what time
  to wake: its clock may be wrong.
- **A token in the path.** busybox `wget` on a Kindle 4 can't always send
  headers; a path can't be forgotten.
