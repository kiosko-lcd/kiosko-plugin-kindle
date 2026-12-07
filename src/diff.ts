/**
 * What changed between the picture the Kindle has and the new one: the
 * rectangle around every changed pixel (for a partial refresh) and how much
 * of the screen changed (for deciding on a full one). Raw pixels, `bpp`
 * bytes each (1 for gray8, 4 for rgba), rows of `stride` bytes.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Change {
  /** Around every changed pixel; null when nothing changed. */
  rect: Rect | null;
  /** Changed pixels over all of them, 0..1. */
  fraction: number;
}

export function diff(a: Uint8Array, b: Uint8Array, width: number, height: number, stride: number, bpp: 1 | 4): Change {
  let x0 = width, y0 = height, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    for (let x = 0; x < width; x++) {
      const i = row + x * bpp;
      let same = a[i] === b[i];
      if (same && bpp === 4) same = a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2];
      if (same) continue;
      n++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  if (!n) return { rect: null, fraction: 0 };
  return { rect: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, fraction: n / (width * height) };
}
