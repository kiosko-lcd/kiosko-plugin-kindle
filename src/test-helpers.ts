/** For the tests: pages as Kiosko hands them to the device (gray8 on 16 levels), a fake clock and fake hooks. */
import type { DeviceFrame } from '@kiosko/sdk';
import type { Hooks, ScreenState } from './screen.ts';

process.env.TZ = 'Europe/Madrid';

/** A white page with black boxes, on the 16 levels (multiples of 17). */
export function page(width: number, height: number, boxes: [number, number, number, number, number?][] = []): Buffer {
  const b = Buffer.alloc(width * height, 255);
  for (const [x, y, w, h, v = 0] of boxes) for (let j = y; j < y + h; j++) b.fill(v, j * width + x, j * width + x + w);
  return b;
}

let seq = 0;
export const frame = (data: Buffer, width: number, height: number, at = 0): DeviceFrame => ({ format: 'gray8', width, height, stride: width, data, color: { kind: 'gray', levels: 16 }, seq: ++seq, at });

/** Hooks with a clock the test moves and a frame it sets; what the screen asked is kept. */
export function fakeHooks(start: number) {
  const h = {
    t: start,
    current: null as DeviceFrame | null,
    wakes: [] as (number | null)[],
    paints: 0,
    presence: [] as string[],
    states: [] as ScreenState[],
    /** What `paintNow` makes (default: the current frame). */
    paint: null as null | (() => DeviceFrame | null),
  };
  const hooks: Hooks = {
    now: () => h.t,
    latest: () => h.current,
    paintNow: async () => {
      h.paints++;
      if (h.paint) h.current = h.paint();
      return h.current;
    },
    wakeAt: (at) => void h.wakes.push(at),
    setPresence: (s) => void h.presence.push(s),
    changed: (s) => void h.states.push({ ...s }),
  };
  return { h, hooks };
}

/** `key=value` lines into an object. */
export const parse = (text: string): Record<string, string> => Object.fromEntries(text.trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));

/** Sum and count of a buffer's bytes: compared instead of the buffers. */
export const sums = (b: Uint8Array): [number, number] => {
  let s = 0, w = 0;
  for (let i = 0; i < b.length; i++) {
    s += b[i]!;
    w += b[i]! * ((i % 251) + 1);
  }
  return [s, w];
};
