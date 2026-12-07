/**
 * The picture the Kindle gets: a grayscale PNG of 4 or 8 bits (or, for the
 * Colorsoft, an RGB one of 8 bits a channel), made from the raw pixels
 * Kiosko hands the device (`gray8`: a byte a pixel, already on the panel's
 * 16 levels; `rgba`). Only `node:zlib`, no dependencies.
 *
 * Why the plugin encodes it and doesn't ask Kiosko for a `png`: a pull
 * screen's frames come without `changed` (Kiosko computes it only for push
 * screens, against what it pushed), and the plugin needs the raw pixels to
 * say which part changed since the picture the Kindle has. Encoding a page
 * is a few milliseconds.
 *
 * `decodePng` reads back what `encodePng` writes (and any non-interlaced
 * grayscale or RGB PNG of 8 bits or less): for the tests and the e2e script.
 */
import { promisify } from 'node:util';
import { crc32, deflate, deflateSync, inflateSync } from 'node:zlib';

const deflateAsync = promisify(deflate);

/** zlib's level: on the e2e's pages 6 is about 8 % bigger than 9 in an eighth of the time (34 ms, not 212, for a Paperwhite page). */
const LEVEL = 6;

export type PngKind = 'gray4' | 'gray8' | 'rgb8';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(data, crc32(head.subarray(4))) >>> 0);
  return Buffer.concat([head, data, crc]);
}

/** Bytes a row of the picture takes in the PNG, before its filter byte. */
export const rowBytes = (kind: PngKind, width: number): number => (kind === 'gray4' ? Math.ceil(width / 2) : kind === 'gray8' ? width : width * 3);

/**
 * Encodes raw pixels: `gray8` (a byte a pixel, `stride` bytes a row) for
 * `gray4`/`gray8`, `rgba` for `rgb8`. For `gray4` each byte becomes its
 * nearest of the 16 levels (0, 17, 34 … 255). Each row is filtered with
 * None or Up, whichever leaves smaller numbers: pages are text on white,
 * where Up turns repeated rows into zeros.
 */
function filtered(pixels: Uint8Array, width: number, height: number, stride: number, kind: PngKind): { raw: Buffer; ihdr: Buffer } {
  const rb = rowBytes(kind, width);
  const raw = Buffer.alloc((rb + 1) * height);
  let prev = Buffer.alloc(rb);
  let row = Buffer.alloc(rb);
  for (let y = 0; y < height; y++) {
    const at = y * stride;
    if (kind === 'gray8') for (let x = 0; x < width; x++) row[x] = pixels[at + x]!;
    else if (kind === 'gray4') {
      row.fill(0);
      for (let x = 0; x < width; x++) {
        const v = Math.round(pixels[at + x]! / 17);
        row[x >> 1]! |= x & 1 ? v : v << 4;
      }
    } else for (let x = 0; x < width; x++) {
      row[x * 3] = pixels[at + x * 4]!;
      row[x * 3 + 1] = pixels[at + x * 4 + 1]!;
      row[x * 3 + 2] = pixels[at + x * 4 + 2]!;
    }
    // None or Up: the one whose bytes, read as signed, add up to less.
    let none = 0, up = 0;
    for (let i = 0; i < rb; i++) {
      const a = row[i]!, d = (row[i]! - prev[i]!) & 0xff;
      none += a < 128 ? a : 256 - a;
      up += d < 128 ? d : 256 - d;
    }
    const o = y * (rb + 1);
    if (up < none) {
      raw[o] = 2;
      for (let i = 0; i < rb; i++) raw[o + 1 + i] = (row[i]! - prev[i]!) & 0xff;
    } else {
      raw[o] = 0;
      row.copy(raw, o + 1);
    }
    [prev, row] = [row, prev];
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = kind === 'gray4' ? 4 : 8;
  ihdr[9] = kind === 'rgb8' ? 2 : 0; // colour type: 0 gray, 2 RGB
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filtering
  ihdr[12] = 0; // not interlaced
  return { raw, ihdr };
}

const assemble = (ihdr: Buffer, idat: Buffer): Buffer => Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);

export function encodePng(pixels: Uint8Array, width: number, height: number, stride: number, kind: PngKind): Buffer {
  const { raw, ihdr } = filtered(pixels, width, height, stride, kind);
  return assemble(ihdr, deflateSync(raw, { level: LEVEL }));
}

/** The same, compressing on libuv's thread pool: Kiosko's event loop doesn't wait for it. */
export async function encodePngAsync(pixels: Uint8Array, width: number, height: number, stride: number, kind: PngKind): Promise<Buffer> {
  const { raw, ihdr } = filtered(pixels, width, height, stride, kind);
  return assemble(ihdr, await deflateAsync(raw, { level: LEVEL }));
}

export interface DecodedPng {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  /** Gray: a byte a pixel, 0..255 (a 4-bit level times 17). RGB: 3 bytes a pixel. */
  pixels: Buffer;
  channels: 1 | 3;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Reads a non-interlaced grayscale (1–8 bits) or RGB (8 bits) PNG. Throws on anything else. */
export function decodePng(png: Buffer): DecodedPng {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let at = 8, width = 0, height = 0, bitDepth = 0, colorType = -1;
  const idat: Buffer[] = [];
  while (at < png.length) {
    const len = png.readUInt32BE(at);
    const type = png.toString('ascii', at + 4, at + 8);
    const data = png.subarray(at + 8, at + 8 + len);
    if ((crc32(png.subarray(at + 4, at + 8 + len)) >>> 0) !== png.readUInt32BE(at + 8 + len)) throw new Error(`bad CRC in ${type}`);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8]!;
      colorType = data[9]!;
      if (data[12] !== 0) throw new Error('interlaced PNG');
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    at += 12 + len;
  }
  if (!(colorType === 0 && [1, 2, 4, 8].includes(bitDepth)) && !(colorType === 2 && bitDepth === 8)) throw new Error(`unsupported PNG: colour type ${colorType}, ${bitDepth} bits`);
  const channels = colorType === 2 ? 3 : 1;
  const bpp = Math.max(1, (bitDepth * channels) >> 3);
  const rb = Math.ceil((width * bitDepth * channels) / 8);
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length !== (rb + 1) * height) throw new Error('wrong data length');
  const rows = Buffer.alloc(rb * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (rb + 1)]!;
    const src = y * (rb + 1) + 1, dst = y * rb;
    for (let i = 0; i < rb; i++) {
      const a = i >= bpp ? rows[dst + i - bpp]! : 0;
      const b = y > 0 ? rows[dst - rb + i]! : 0;
      const c = y > 0 && i >= bpp ? rows[dst - rb + i - bpp]! : 0;
      const x = raw[src + i]!;
      rows[dst + i] = (f === 0 ? x : f === 1 ? x + a : f === 2 ? x + b : f === 3 ? x + ((a + b) >> 1) : f === 4 ? x + paeth(a, b, c) : NaN) & 0xff;
      if (f > 4) throw new Error(`bad filter ${f}`);
    }
  }
  const pixels = Buffer.alloc(width * height * channels);
  if (channels === 3 || bitDepth === 8) {
    for (let y = 0; y < height; y++) rows.copy(pixels, y * width * channels, y * rb, y * rb + width * channels);
  } else {
    const max = (1 << bitDepth) - 1, per = 8 / bitDepth;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const byte = rows[y * rb + Math.floor(x / per)]!;
        const v = (byte >> (8 - bitDepth * ((x % per) + 1))) & max;
        pixels[y * width + x] = Math.round((v * 255) / max);
      }
  }
  return { width, height, bitDepth, colorType, pixels, channels };
}
