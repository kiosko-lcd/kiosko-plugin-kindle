/**
 * Kindle models: what each panel is, so the picture is made for it and the
 * client paints it as it comes, with nothing to convert.
 *
 * Sources (read 2026-12-07; see docs/models.md):
 *   - KOReader, frontend/device/kindle/device.lua: the device codes by model
 *     and how they are read from the serial number;
 *   - FBInk, fbink_device_id.c/.h: the same codes (as numbers in its own
 *     base 32), names, platforms and framebuffer quirks;
 *   - MobileRead wiki, "Kindle Serial Numbers" and "Eips";
 *   - Wikipedia, "Amazon Kindle": panel sizes and ppi;
 *   - kindle-dash and TRMNL's Kindle client: what `eips -g` is fed in
 *     practice (an 8-bit grayscale PNG at the panel's size, upright) and how
 *     they wake the device on a timer.
 *
 * Every model shows 16 grays (the Colorsoft: 16 grays at 300 ppi, colour at
 * 150 ppi through a Kaleido filter). Width and height are the panel's own,
 * upright (portrait), which is how `eips -g` draws a picture: it doesn't turn
 * one. Only the Kindle 4 NT will be tried on a real device; the rest are as
 * the sources say, untried.
 */

export interface KindleProfile {
  id: string;
  name: string;
  year: number;
  /** Panel pixels, upright. 0: not known (the size the client reports is used). */
  width: number;
  height: number;
  ppi: number;
  touch: boolean;
  /** A colour panel (Kaleido): the picture can be RGB. */
  color: boolean;
  /** The framebuffer, for whoever writes a client (FBInk and eips deal with it). */
  framebuffer: string;
  /** What its `eips` takes. */
  eips: string;
  /** How a client wakes it on a timer: `mxc_rtc` (…/mxc_rtc.0/wakeup_enable), `wakealarm` (/sys/class/rtc/rtcN/wakealarm), null: not seen in a source. */
  wake: 'mxc_rtc' | 'wakealarm' | null;
  /** Device codes from its serial number (see `deviceCode`). */
  codes: readonly string[];
  /** What the sources don't agree on or don't say. */
  unsure?: string;
}

export const PROFILES: readonly KindleProfile[] = [
  { id: 'k2', name: "Kindle 2", year: 2009, width: 600, height: 800, ppi: 167, touch: false, color: false, framebuffer: "4 bits a pixel (einkfb), inverted palette", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["02", "03"] },
  { id: 'dx', name: "Kindle DX", year: 2009, width: 824, height: 1200, ppi: 150, touch: false, color: false, framebuffer: "4 bits a pixel (einkfb), inverted palette", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["04", "05"] },
  { id: 'dxg', name: "Kindle DX Graphite", year: 2010, width: 824, height: 1200, ppi: 150, touch: false, color: false, framebuffer: "4 bits a pixel (einkfb), inverted palette", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["09"] },
  { id: 'k3', name: "Kindle Keyboard (3rd gen)", year: 2010, width: 600, height: 800, ppi: 167, touch: false, color: false, framebuffer: "4 bits a pixel (einkfb), inverted palette", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["08", "06", "0A"] },
  { id: 'k4', name: "Kindle 4 NT (2011)", year: 2011, width: 600, height: 800, ppi: 167, touch: false, color: false, framebuffer: "8 bits a pixel (einkfb), inverted palette", eips: "eips -g PNG or JPEG; -f full refresh; no -x/-y", wake: "mxc_rtc", codes: ["0E"] },
  { id: 'k4b', name: "Kindle 4 NT, black (2012, \"Kindle 5\")", year: 2012, width: 600, height: 800, ppi: 167, touch: false, color: false, framebuffer: "8 bits a pixel (einkfb), inverted palette", eips: "eips -g PNG or JPEG; -f full refresh; no -x/-y", wake: "mxc_rtc", codes: ["23"], unsure: "timed wake as the K4 (same platform), not seen in a source" },
  { id: 'kt', name: "Kindle Touch", year: 2011, width: 600, height: 800, ppi: 167, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["0F", "11", "10", "12"] },
  { id: 'pw1', name: "Kindle Paperwhite 1", year: 2012, width: 758, height: 1024, ppi: 212, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["24", "1B", "1D", "1F", "1C", "20"], unsure: "width 758 (KOReader) or 768 (Wikipedia)" },
  { id: 'pw2', name: "Kindle Paperwhite 2", year: 2013, width: 758, height: 1024, ppi: 212, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["D4", "5A", "D5", "D6", "D7", "D8", "F2", "17", "60", "F4", "F9", "62", "61", "5F"], unsure: "width 758 (KOReader) or 768 (Wikipedia)" },
  { id: 'kt2', name: "Kindle (7th gen)", year: 2014, width: 600, height: 800, ppi: 167, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["C6", "DD"] },
  { id: 'kv', name: "Kindle Voyage", year: 2014, width: 1072, height: 1448, ppi: 300, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["13", "54", "2A", "4F", "52", "53"] },
  { id: 'pw3', name: "Kindle Paperwhite 3", year: 2015, width: 1072, height: 1448, ppi: 300, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["0G1", "0G2", "0G4", "0G5", "0G6", "0G7", "0KB", "0KC", "0KD", "0KE", "0KF", "0KG", "0LK", "0LL"] },
  { id: 'koa', name: "Kindle Oasis 1", year: 2016, width: 1072, height: 1448, ppi: 300, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["0GC", "0GD", "0GR", "0GS", "0GT", "0GU"] },
  { id: 'kt3', name: "Kindle (8th gen)", year: 2016, width: 600, height: 800, ppi: 167, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["0DU", "0K9", "0KA"] },
  { id: 'koa2', name: "Kindle Oasis 2", year: 2017, width: 1264, height: 1680, ppi: 300, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["0LM", "0LN", "0LP", "0LQ", "0P1", "0P2", "0P6", "0P7", "0P8", "0S1", "0S2", "0S3", "0S4", "0S7", "0SA"] },
  { id: 'pw4', name: "Kindle Paperwhite 4", year: 2018, width: 1072, height: 1448, ppi: 300, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["0PP", "0T1", "0T2", "0T3", "0T4", "0T5", "0T6", "0T7", "0TJ", "0TK", "0TL", "0TM", "0TN", "102", "103", "16Q", "16R", "16S", "16T", "16U", "16V"] },
  { id: 'kt4', name: "Kindle (10th gen)", year: 2019, width: 600, height: 800, ppi: 167, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: "wakealarm", codes: ["10L", "0WF", "0WG", "0WH", "0WJ", "0VB"] },
  { id: 'koa3', name: "Kindle Oasis 3", year: 2019, width: 1264, height: 1680, ppi: 300, touch: true, color: false, framebuffer: "8 bits a pixel (mxcfb; assumed, read it on the device); rows may be padded: use the line length", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["11L", "0WQ", "0WP", "0WN", "0WM", "0WL"] },
  { id: 'pw5', name: "Kindle Paperwhite 5", year: 2021, width: 1236, height: 1648, ppi: 300, touch: true, color: false, framebuffer: "MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e)", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["1Q0", "1PX", "1VD", "21A", "2BJ", "2DK"] },
  { id: 'pw5se', name: "Kindle Paperwhite 5 Signature Edition", year: 2021, width: 1236, height: 1648, ppi: 300, touch: true, color: false, framebuffer: "MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e)", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["1LG", "219", "2BH"] },
  { id: 'kt5', name: "Kindle (11th gen, 2022)", year: 2022, width: 1072, height: 1448, ppi: 300, touch: true, color: false, framebuffer: "MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e)", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: "wakealarm", codes: ["22D", "25T", "23A", "2AQ", "2AP", "1XH", "22C"] },
  { id: 'ks', name: "Kindle Scribe", year: 2022, width: 1860, height: 2480, ppi: 300, touch: true, color: false, framebuffer: "MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e)", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["27J", "2BL", "263", "227", "2BM", "23L", "23M", "270"] },
  { id: 'pw6', name: "Kindle Paperwhite 6 (2024)", year: 2024, width: 1272, height: 1696, ppi: 300, touch: true, color: false, framebuffer: "MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e)", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["33W", "33X", "346", "349", "3H3", "3H5", "3H8", "3HA", "3J5", "3JS"], unsure: "panel size from Wikipedia only" },
  { id: 'kt6', name: "Kindle (12th gen, 2024)", year: 2024, width: 1072, height: 1448, ppi: 300, touch: true, color: false, framebuffer: "MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e)", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: "wakealarm", codes: ["A89", "3L2", "3L3", "3L4", "3L5", "3L6", "3KM"] },
  { id: 'ks2', name: "Kindle Scribe (2024)", year: 2024, width: 1860, height: 2480, ppi: 300, touch: true, color: false, framebuffer: "MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e)", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["3V0", "3V1", "3X5", "3UV", "3X4", "3X3", "41E", "41D", "410"], unsure: "41D (FBInk) or 410 (KOReader)" },
  { id: 'kcs', name: "Kindle Colorsoft", year: 2024, width: 1264, height: 1680, ppi: 300, touch: true, color: true, framebuffer: "RGB framebuffer (24 bits; FBInk forces it), Kaleido colour filter at half the resolution", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["3H2", "3H4", "3H6", "3H7", "3H9", "3JT", "3J6", "455", "456", "4EP", "34X", "3HB"] },
  { id: 'kcs2', name: "Kindle Colorsoft (2025)", year: 2025, width: 1264, height: 1680, ppi: 300, touch: true, color: true, framebuffer: "RGB framebuffer (24 bits; FBInk forces it), Kaleido colour filter at half the resolution", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["5R6", "5R7", "5R8", "5R9", "5RA", "5RB", "65R", "65S", "65T"], unsure: "which codes are which model is inferred" },
  { id: 'ks3', name: "Kindle Scribe (3rd gen, 2025)", year: 2025, width: 0, height: 0, ppi: 300, touch: true, color: false, framebuffer: "MediaTek (hwtcon); depth and row length read from the device (eips -i, fbink -e)", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["4PG", "4PE", "4PL", "4F8", "4FA", "454"], unsure: "panel size not published in the sources read" },
  { id: 'kscs', name: "Kindle Scribe Colorsoft", year: 2025, width: 0, height: 0, ppi: 300, touch: true, color: true, framebuffer: "RGB framebuffer (24 bits; FBInk forces it), Kaleido colour filter at half the resolution", eips: "eips -g PNG or JPEG; -f full refresh; -x/-y offsets; -w waveform", wake: null, codes: ["4VX", "4PF", "4PH", "4F9", "4FB", "46P"], unsure: "panel size not published in the sources read" },
];

export const PROFILE_IDS = PROFILES.map((p) => p.id);

const BY_ID = new Map(PROFILES.map((p) => [p.id, p]));
const BY_CODE = new Map(PROFILES.flatMap((p) => p.codes.map((c) => [c, p] as const)));

export const profileById = (id: string): KindleProfile | undefined => BY_ID.get(id);

/**
 * The device code in a Kindle's serial number (`/proc/usid`), as KOReader
 * and FBInk read it: serials starting with B or 9 (up to the Voyage) carry
 * it in their 3rd and 4th characters (`B00E…` → `0E`); the newer ones (G…)
 * in the 4th to 6th (`G090G1…` → `0G1`). A code alone (2 or 3 characters)
 * is taken as it is. Null when it doesn't look like either.
 */
export function deviceCode(serialOrCode: string): string | null {
  const s = serialOrCode.trim().toUpperCase();
  if (!/^[0-9A-Z]{2,24}$/.test(s)) return null;
  if (s.length <= 3) return s;
  if (s[0] === 'B' || s[0] === '9') return s.slice(2, 4);
  return s.length >= 6 ? s.slice(3, 6) : null;
}

/** What the client said about itself: a serial or device code, and/or its framebuffer's size. */
export interface Hint {
  code?: string | null;
  fb?: { width: number; height: number } | null;
}

export interface Detection {
  profile: KindleProfile | null;
  /** How it was found: the code, the framebuffer's size (several models share one: the oldest is named), or not at all. */
  by: 'code' | 'size' | 'none';
  code: string | null;
}

/** The model a client is, from its code, else from its framebuffer's size (either way round). */
export function detect(hint: Hint): Detection {
  const code = hint.code ? deviceCode(hint.code) : null;
  const byCode = code ? BY_CODE.get(code) : undefined;
  if (byCode) return { profile: byCode, by: 'code', code };
  const fb = hint.fb;
  if (fb && fb.width > 0 && fb.height > 0) {
    const [w, h] = fb.width <= fb.height ? [fb.width, fb.height] : [fb.height, fb.width];
    const bySize = PROFILES.find((p) => p.width === w && p.height === h);
    if (bySize) return { profile: bySize, by: 'size', code };
  }
  return { profile: null, by: 'none', code };
}

/**
 * The profile a screen uses: the one chosen in its options, else the one
 * detected, else none (then the screen's own size is all there is).
 */
export function chooseProfile(option: string, detected: KindleProfile | null): KindleProfile | null {
  if (option && option !== 'auto') return profileById(option) ?? detected;
  return detected;
}
