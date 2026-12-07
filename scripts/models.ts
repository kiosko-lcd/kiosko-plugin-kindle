/**
 * Writes docs/models.md from src/profiles.ts: the models, their panels and
 * their device codes, with where each fact comes from.
 *
 *   node --conditions=source scripts/models.ts
 */
import { writeFileSync } from 'node:fs';
import { PROFILES } from '../src/profiles.ts';

const WAKE = { mxc_rtc: '`/sys/devices/platform/mxc_rtc.0/wakeup_enable`', wakealarm: '`/sys/class/rtc/rtcN/wakealarm`' } as const;
const rows = PROFILES.map((p) =>
  [
    `\`${p.id}\``,
    p.name,
    p.year,
    p.width ? `${p.width}×${p.height}` : '?',
    p.ppi,
    p.color ? '16 grays + colour (Kaleido)' : '16 grays',
    p.touch ? 'yes' : 'no',
    p.framebuffer,
    p.wake ? WAKE[p.wake] : '—',
    p.codes.map((c) => `\`${c}\``).join(' '),
    p.unsure ?? '',
  ].join(' | '),
);

const md = `# Kindle models

Written by \`scripts/models.ts\` from \`src/profiles.ts\`. **Only the Kindle 4 NT is
being tried on a real device**; every other row is what the sources say,
untried.

- **Panel**: its own pixels, upright (portrait). That is the size and the way
  round of the picture the plugin serves: \`eips -g\` draws a picture as it is,
  it doesn't turn one, so a Kindle screen in Kiosko is set up upright at this
  size (or on its side with a rotation, and Kiosko turns the frames).
- **Code**: the device code in the serial number (\`/proc/usid\`). Serials that
  start with \`B\` or \`9\` carry it in characters 3–4 (\`B00E…\` → \`0E\`); the newer
  ones (\`G…\`) in characters 4–6 (\`G090G1…\` → \`0G1\`). The client sends the whole
  serial (\`?model=\`); the plugin reads the code out of it.
- **Timed wake**: how a client can sleep the Kindle and wake it on a timer, as
  kindle-dash (Kindle 4) and TRMNL's client (10th–12th gen) do; "—" when no
  source shows one. Plugged in and refreshing every minute, a client needs
  none: it stays awake and sleeps with \`sleep\`.
- **Framebuffer**: for whoever writes a client; \`eips\` and FBInk deal with it.
  Address rows by the framebuffer's line length, never width × bytes.

| Id | Model | Year | Panel | ppi | Grays | Touch | Framebuffer | Timed wake | Codes | Not certain |
|---|---|---|---|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r} |`).join('\n')}

## What \`eips\` takes

\`eips -g <file>\` draws a PNG or a JPEG, by default with a partial (quick, no
flash) refresh; \`-f\` makes it full (with a flash, clearing ghosts). On the
Kindle 4, \`-x\`, \`-y\` and \`-v\` don't work; from the Kindle Touch on, \`-x\`/\`-y\`
place the picture and \`-w gc16|gl16|du\` choose the waveform. Neither has an
option to refresh only a rectangle, which is why the plugin serves the whole
picture every time and gives the rectangle as information (FBInk can use it).

kindle-dash, tried on a Kindle 4 NT, feeds \`eips -g\` an **8-bit grayscale PNG
without alpha at the panel's size**: what the plugin serves by default. No
source says the Kindle 4's \`eips\` takes a 4-bit PNG; the option is there
(**Picture depth → 4-bit**), to be tried on the device.

## Sources

Read on 7 December 2026:

- KOReader, \`frontend/device/kindle/device.lua\` (device codes by model, the
  serial rule) and its framebuffer code (\`ffi/framebuffer_linux.lua\`,
  \`ffi/framebuffer_mxcfb.lua\`): https://github.com/koreader/koreader,
  https://github.com/koreader/koreader-base
- FBInk, \`fbink_device_id.c\` and \`fbink_device_id.h\` (the same codes as numbers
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
`;
writeFileSync(new URL('../docs/models.md', import.meta.url), md);
console.log('docs/models.md');
