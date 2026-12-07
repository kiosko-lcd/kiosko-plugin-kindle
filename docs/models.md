# Kindle models

Written by `scripts/models.ts` from `src/profiles.ts`. **Only the Kindle 4 NT is
being tried on a real device**; every other row is what the sources say,
untried.

- **Panel**: its own pixels, upright (portrait). That is the size and the way
  round of the picture the plugin serves: `eips -g` draws a picture as it is,
  it doesn't turn one, so a Kindle screen in Kiosko is set up upright at this
  size (or on its side with a rotation, and Kiosko turns the frames).
- **Code**: the device code in the serial number (`/proc/usid`). Serials that
  start with `B` or `9` carry it in characters 3–4 (`B00E…` → `0E`); the newer
  ones (`G…`) in characters 4–6 (`G090G1…` → `0G1`). The client sends the whole
  serial (`?model=`); the plugin reads the code out of it.
- **Timed wake**: how a client can sleep the Kindle and wake it on a timer, as
  kindle-dash (Kindle 4) and TRMNL's client (10th–12th gen) do; "—" when no
  source shows one. Plugged in and refreshing every minute, a client needs
  none: it stays awake and sleeps with `sleep`.
- **Framebuffer**: for whoever writes a client; `eips` and FBInk deal with it.
  Address rows by the framebuffer's line length, never width × bytes.

| Id | Model | Year | Panel | ppi | Grays | Touch | Framebuffer | Timed wake | Codes | Not certain |
|---|---|---|---|---|---|---|---|---|---|---|
| `k2` | Kindle 2 | 2009 | 600×800 | 167 | 16 grays | no | 4 bits a pixel (einkfb), inverted palette | — | `02` `03` |  |
| `dx` | Kindle DX | 2009 | 824×1200 | 150 | 16 grays | no | 4 bits a pixel (einkfb), inverted palette | — | `04` `05` |  |
| `dxg` | Kindle DX Graphite | 2010 | 824×1200 | 150 | 16 grays | no | 4 bits a pixel (einkfb), inverted palette | — | `09` |  |
| `k3` | Kindle Keyboard (3rd gen) | 2010 | 600×800 | 167 | 16 grays | no | 4 bits a pixel (einkfb), inverted palette | — | `08` `06` `0A` |  |
| `k4` | Kindle 4 NT (2011) | 2011 | 600×800 | 167 | 16 grays | no | 8 bits a pixel (einkfb), inverted palette | `/sys/devices/platform/mxc_rtc.0/wakeup_enable` | `0E` |  |
| `k4b` | Kindle 4 NT, black (2012, "Kindle 5") | 2012 | 600×800 | 167 | 16 grays | no | 8 bits a pixel (einkfb), inverted palette | `/sys/devices/platform/mxc_rtc.0/wakeup_enable` | `23` | timed wake as the K4 (same platform), not seen in a source |
| `kt` | Kindle Touch | 2011 | 600×800 | 167 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `0F` `11` `10` `12` |  |
| `pw1` | Kindle Paperwhite 1 | 2012 | 758×1024 | 212 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `24` `1B` `1D` `1F` `1C` `20` | width 758 (KOReader) or 768 (Wikipedia) |
| `pw2` | Kindle Paperwhite 2 | 2013 | 758×1024 | 212 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `D4` `5A` `D5` `D6` `D7` `D8` `F2` `17` `60` `F4` `F9` `62` `61` `5F` | width 758 (KOReader) or 768 (Wikipedia) |
| `kt2` | Kindle (7th gen) | 2014 | 600×800 | 167 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `C6` `DD` |  |
| `kv` | Kindle Voyage | 2014 | 1072×1448 | 300 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `13` `54` `2A` `4F` `52` `53` |  |
| `pw3` | Kindle Paperwhite 3 | 2015 | 1072×1448 | 300 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `0G1` `0G2` `0G4` `0G5` `0G6` `0G7` `0KB` `0KC` `0KD` `0KE` `0KF` `0KG` `0LK` `0LL` |  |
| `koa` | Kindle Oasis 1 | 2016 | 1072×1448 | 300 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `0GC` `0GD` `0GR` `0GS` `0GT` `0GU` |  |
| `kt3` | Kindle (8th gen) | 2016 | 600×800 | 167 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `0DU` `0K9` `0KA` |  |
| `koa2` | Kindle Oasis 2 | 2017 | 1264×1680 | 300 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `0LM` `0LN` `0LP` `0LQ` `0P1` `0P2` `0P6` `0P7` `0P8` `0S1` `0S2` `0S3` `0S4` `0S7` `0SA` |  |
| `pw4` | Kindle Paperwhite 4 | 2018 | 1072×1448 | 300 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `0PP` `0T1` `0T2` `0T3` `0T4` `0T5` `0T6` `0T7` `0TJ` `0TK` `0TL` `0TM` `0TN` `102` `103` `16Q` `16R` `16S` `16T` `16U` `16V` |  |
| `kt4` | Kindle (10th gen) | 2019 | 600×800 | 167 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | `/sys/class/rtc/rtcN/wakealarm` | `10L` `0WF` `0WG` `0WH` `0WJ` `0VB` |  |
| `koa3` | Kindle Oasis 3 | 2019 | 1264×1680 | 300 | 16 grays | yes | 8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length | — | `11L` `0WQ` `0WP` `0WN` `0WM` `0WL` |  |
| `pw5` | Kindle Paperwhite 5 | 2021 | 1236×1648 | 300 | 16 grays | yes | MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e) | — | `1Q0` `1PX` `1VD` `21A` `2BJ` `2DK` |  |
| `pw5se` | Kindle Paperwhite 5 Signature Edition | 2021 | 1236×1648 | 300 | 16 grays | yes | MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e) | — | `1LG` `219` `2BH` |  |
| `kt5` | Kindle (11th gen, 2022) | 2022 | 1072×1448 | 300 | 16 grays | yes | MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e) | `/sys/class/rtc/rtcN/wakealarm` | `22D` `25T` `23A` `2AQ` `2AP` `1XH` `22C` |  |
| `ks` | Kindle Scribe | 2022 | 1860×2480 | 300 | 16 grays | yes | MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e) | — | `27J` `2BL` `263` `227` `2BM` `23L` `23M` `270` |  |
| `pw6` | Kindle Paperwhite 6 (2024) | 2024 | 1272×1696 | 300 | 16 grays | yes | MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e) | — | `33W` `33X` `346` `349` `3H3` `3H5` `3H8` `3HA` `3J5` `3JS` | panel size from Wikipedia only |
| `kt6` | Kindle (12th gen, 2024) | 2024 | 1072×1448 | 300 | 16 grays | yes | MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e) | `/sys/class/rtc/rtcN/wakealarm` | `A89` `3L2` `3L3` `3L4` `3L5` `3L6` `3KM` |  |
| `ks2` | Kindle Scribe (2024) | 2024 | 1860×2480 | 300 | 16 grays | yes | MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e) | — | `3V0` `3V1` `3X5` `3UV` `3X4` `3X3` `41E` `41D` `410` | 41D (FBInk) or 410 (KOReader) |
| `kcs` | Kindle Colorsoft | 2024 | 1264×1680 | 300 | 16 grays + colour (Kaleido) | yes | RGB framebuffer (24 bits; FBInk forces it), Kaleido colour filter at half the resolution | — | `3H2` `3H4` `3H6` `3H7` `3H9` `3JT` `3J6` `455` `456` `4EP` `34X` `3HB` |  |
| `kcs2` | Kindle Colorsoft (2025) | 2025 | 1264×1680 | 300 | 16 grays + colour (Kaleido) | yes | RGB framebuffer (24 bits; FBInk forces it), Kaleido colour filter at half the resolution | — | `5R6` `5R7` `5R8` `5R9` `5RA` `5RB` `65R` `65S` `65T` | which codes are which model is inferred |
| `ks3` | Kindle Scribe (3rd gen, 2025) | 2025 | ? | 300 | 16 grays | yes | MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e) | — | `4PG` `4PE` `4PL` `4F8` `4FA` `454` | panel size not published in the sources read |
| `kscs` | Kindle Scribe Colorsoft | 2025 | ? | 300 | 16 grays + colour (Kaleido) | yes | RGB framebuffer (24 bits; FBInk forces it), Kaleido colour filter at half the resolution | — | `4VX` `4PF` `4PH` `4F9` `4FB` `46P` | panel size not published in the sources read |

## What `eips` takes

`eips -g <file>` draws a PNG or a JPEG, by default with a partial (quick, no
flash) refresh; `-f` makes it full (with a flash, clearing ghosts). On the
Kindle 4, `-x`, `-y` and `-v` don't work; from the Kindle Touch on, `-x`/`-y`
place the picture and `-w gc16|gl16|du` choose the waveform. Neither has an
option to refresh only a rectangle, which is why the plugin serves the whole
picture every time and gives the rectangle as information (FBInk can use it).

kindle-dash, tried on a Kindle 4 NT, feeds `eips -g` an **8-bit grayscale PNG
without alpha at the panel's size**: what the plugin serves by default. No
source says the Kindle 4's `eips` takes a 4-bit PNG; the option is there
(**Picture depth → 4-bit**), to be tried on the device.

## Sources

Read on 7 December 2026:

- KOReader, `frontend/device/kindle/device.lua` (device codes by model, the
  serial rule) and its framebuffer code (`ffi/framebuffer_linux.lua`,
  `ffi/framebuffer_mxcfb.lua`): https://github.com/koreader/koreader,
  https://github.com/koreader/koreader-base
- FBInk, `fbink_device_id.c` and `fbink_device_id.h` (the same codes as numbers
  in its own base 32, names, platforms, framebuffer quirks):
  https://github.com/NiLuJe/FBInk
- MobileRead wiki, *Kindle Serial Numbers* and *Eips*:
  https://wiki.mobileread.com/wiki/Kindle_Serial_Numbers,
  https://wiki.mobileread.com/wiki/Eips
- Wikipedia, *Amazon Kindle* (panel sizes and ppi):
  https://en.wikipedia.org/wiki/Amazon_Kindle
- kindle-dash: https://github.com/pascalw/kindle-dash
- TRMNL's Kindle client: https://github.com/usetrmnl/trmnl-kindle

Where they disagree (the Paperwhite 1 and 2 width, one Scribe 2024 code) or
say nothing (the 2025 Scribes' panels), the last column says so.
