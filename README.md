# kiosko-plugin-kindle

An old Kindle as a [Kiosko](https://github.com/kiosko-lcd/kiosko) screen: plugged in and jailbroken, it asks for its picture every minute over the local network and draws it in its 16 grays, only what changed, with a full refresh now and then to clear the ghosts. Kindle 2 to Paperwhite 6, Oasis, Scribe and Colorsoft, found out from the serial number.

**This is Kiosko's side**: the screen, the pictures made for each panel, and the small HTTP server a Kindle asks. The Kindle needs a small client of its own (a shell script with `wget` and `eips`), which is **not here yet**: [docs/protocol.md](docs/protocol.md) is what it will follow, and `scripts/kindle-sim.sh` plays it with `curl`. Nothing here jailbreaks a Kindle or tells how.

| Kindle 4 NT, 600×800 | Paperwhite 3, 1072×1448 |
|---|---|
| ![What a Kindle 4 draws](docs/kindle-6.png) | ![What a Paperwhite draws](docs/kindle-hd.png) |

*What the simulated Kindles of the end-to-end test downloaded: 8-bit PNGs in the panel's 16 grays, at its size, in Kiosko's demo mode (sample data).*

## Install

In Kiosko, **Plugins → Install from npm** → `kiosko-plugin-kindle`, then restart Kiosko. Or from a terminal:

```sh
npm install --prefix ~/.config/kiosko/plugins kiosko-plugin-kindle
```

(macOS: `~/Library/Application Support/Kiosko/plugins`, Windows: `%APPDATA%\Kiosko\plugins`.) It needs Kiosko 0.2.17 or later (screens from plugins).

## A Kindle screen

1. **Screens → New screen**, connection **From a plugin → Kindle (asks over the network)**, upright at the panel's size (600×800 for a Kindle 4; see [docs/models.md](docs/models.md)). Once the Kindle has asked, the screen offers **Found: 600×800** if the size is wrong.
2. **Access token**: empty, the screen serves nothing and its status suggests one: paste it in **Connection → Access token** (a secret field: masked, never in the logs). Change it whenever you like: a Kindle with the old one is shut out.
3. **New page → Kindle 6″** or **Kindle Paperwhite**: a big clock with the date, the weather, the next meeting, the plane overhead and the Kindle's own battery, made for the panel. They use the clock and the weather, calendar and flights plugins; widgets of plugins that aren't installed are left out.
4. The Kindle's client asks `http://<this computer>:7433/v1/<token>/next` (the status shows the address with the token cut short).

A Kindle on its side: make the screen landscape with a rotation (Picture → rotation); Kiosko paints it straight and turns each frame for the panel, so the Kindle still gets an upright picture of its own size and draws it as it comes.

### Options

| | |
|---|---|
| **Model** | *Find out from the Kindle* (default: by its serial number, else its framebuffer's size) or one forced. A Colorsoft gets colour only when chosen here (the colours a screen shows are decided before any Kindle has asked). |
| **Asks every** | 1 min by default, 30 s at least. |
| **Full refresh every** | 15 min by default: a full refresh (with a flash) clears the ghosts partial ones leave. Only with a change: an unchanged screen never flashes. 0: only for new pages. |
| **Also on the hour** | A full refresh with the first change of each hour. |
| **Full refresh when this much changes** | 15 % of the pixels by default: a new page (pages are mostly paper: in the end-to-end test a new page changed 19 % of a Kindle 4's pixels, a minute of clock and countdowns about 1 %). |
| **Picture depth** (advanced) | 8-bit gray (default: what `eips -g` takes on every Kindle), 4-bit (half the size; not known to work on a Kindle 4's `eips`), colour on a Colorsoft. |
| **Listen on**, **Port** (advanced) | `0.0.0.0` (the local network, where the Kindle is) and 7433. Every Kindle screen can share the port: each has its own token. |
| **Asks this long after the minute turns** (advanced) | 5 s: Kiosko paints a second after the minute turns, so the picture is ready when the Kindle asks. |

## How it works

- **Asked, not pushed.** It is a *pull* screen: Kiosko paints it only just before the Kindle is due (a second after the minute turns), not on every change of data, and plays no animations on it.
- **Every minute, on Kiosko's clock.** Each answer says how many seconds to sleep until the next minute plus 5 s; the Kindle's own clock plays no part.
- **No wear for nothing.** The Kindle says which picture it has (`have`); if Kiosko's is the same, it is told `refresh=none` and downloads nothing. Otherwise `partial` (no flash; with the rectangle that changed) or `full` (with a flash): when it doesn't know what the Kindle shows, when much of the screen changed (a new page), and every 15 minutes or on the hour, with the next change.
- **16 grays, made for the panel.** Kiosko reduces the page to the panel's 16 levels with ordered dithering and the high-contrast *ink* theme; the plugin encodes the PNG itself from the raw pixels (it needs them to measure what changed), 15–45 KB a page.
- **The whole picture every time.** `eips -g` draws a whole PNG, and a partial refresh only moves the pixels that change; a Kindle 4's `eips` can't place a crop anyway. See [docs/protocol.md](docs/protocol.md#why-it-is-like-this).
- **Present while it asks.** After three missed minutes the screen is *absent* and Kiosko stops painting it; the next request brings it back.

## Models

Kindle 2, DX and DX Graphite, Keyboard, 4 NT (2011 and the black 2012 one), Touch, Paperwhite 1 to 6, the basic Kindles of the 7th, 8th, 10th, 11th and 12th generations, Voyage, Oasis 1 to 3, Scribe (2022, 2024, 2025), Colorsoft and Scribe Colorsoft: panel, ppi, touch, framebuffer, how its `eips` behaves, how a client can wake it on a timer, and its device codes, from KOReader, FBInk, MobileRead, Wikipedia, kindle-dash and TRMNL's client. **Only the Kindle 4 NT is being tried on a real device**; the rest are untried. The table: [docs/models.md](docs/models.md).

## Widget, source and alert

### Kindle status — `kindle/status`

Each Kindle screen on a line: its battery drawn and in figures (amber under 30 %, red under 15 %, while not charging), a bolt while it charges, and when it last asked. On a Kindle's own page it shows its own battery (both templates have it at the foot). **Screens** picks which.

![Kindle status](docs/status.png) ![Small, in Spanish](docs/status-small.png)

### Kindle screens — `kindle/kindles`

What each Kindle screen's Kindle last said: model, battery, charging, client, when it asked, present or not. Read from what the screens keep in the plugin's cache folder.

**Alert**: a Kindle's battery under **20 %** while it isn't charging (a loose charger): *Kindle "Hall": battery 14 %* (warn), and, if you set **Urgent alert when the battery is under**, a critical one. To have it with no widget on show, turn on **Watch for alerts without a widget** in Settings → Data sources → Kindle screens.

## What it does on your machine

- **Network**: it **listens** on the local network (`0.0.0.0:7433` by default, plain HTTP: a Kindle 4 can't do modern TLS) and contacts nothing. Only three paths exist, each under a screen's token; nothing without one (`401`), no files, no editor, no API. GET and HEAD only, no bodies, short addresses, 60 requests a minute per address, and an address that sends 10 wrong tokens waits for the minute to end. Open the port in your firewall for the Kindle only if you need to.
- **Tokens** are secret fields: masked in the editor, never in the logs or the status (it shows the first four characters). They are compared by their hash.
- **Files**: in its cache folder (RAM on Linux), one small JSON per Kindle screen (model, battery, charging, client, when it asked), written at most every 20 s; in its data folder, the token suggested to a screen that has none (until you paste one). The pictures are only in memory: the last three per screen.
- **What a Kindle sends** (serial number, battery, client version) is checked and kept only as the model it means, the battery and the version: never the serial itself.
- In a sandbox (`kiosko start --sandbox`) the screen stays off unless `--sandbox-allow-lan`.

## Development

```sh
npm install && npm test && npm run check && npm run build
node --conditions=source scripts/screenshots.ts   # docs/status*.png
node --conditions=source scripts/models.ts        # docs/models.md
systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=0 \
  scripts/e2e-sandbox.sh ../../kiosko <editor port> <plugin port> 7
```

The end-to-end test starts a sandboxed Kiosko in demo mode with a Kindle 4 and a Paperwhite screen, and two simulated Kindles that ask every minute for seven minutes (full refreshes every 3 min instead of 15): it keeps every picture they would draw, the log of every answer, and Kiosko's CPU and memory.

## Licence

MIT. See [NOTICE](NOTICE) for the sources of the model table.
