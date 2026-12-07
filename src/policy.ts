/**
 * When the Kindle asks, what it should do (pure, so it can be tested):
 *
 *   - `none`: its picture is the one Kiosko has. Nothing to download or
 *     draw, no wear and no flash.
 *   - `partial`: draw the new picture without flashing (eips's default).
 *     The panel only moves the pixels that change; the rectangle says where.
 *   - `full`: draw it with a flash (`eips -f`), which clears the ghosts that
 *     partial refreshes leave behind.
 *
 * A full refresh is asked when the Kindle doesn't know what it shows (it
 * just started, or sends a picture Kiosko no longer has), when a big part
 * of the screen changes (a new page: `fullAbovePct`), and, when the time for
 * one has come (every `fullEveryMs`, or at the turn of each hour), only with
 * the next change: an unchanged screen is never flashed.
 */
import type { Rect } from './diff.ts';

export type Refresh = 'none' | 'partial' | 'full';

export interface RefreshOptions {
  /** A full refresh at least this often, with a change (0: never by time). */
  fullEveryMs: number;
  /** Also at the first change of each hour. */
  fullOnTheHour: boolean;
  /**
   * A change of this much of the screen's pixels (0–100 %) is drawn in full: a
   * new page. Pages are mostly paper: in the end-to-end test a new page changed
   * 19 % of a Kindle 4's pixels, a minute of a clock and countdowns about 1 %.
   * 0: never by size.
   */
  fullAbovePct: number;
}

export const DEFAULT_REFRESH: RefreshOptions = { fullEveryMs: 15 * 60_000, fullOnTheHour: false, fullAbovePct: 15 };

export interface RefreshInput {
  /** Whether the Kindle said which picture it has and Kiosko still knows it. */
  known: boolean;
  /** Its picture is the current one. */
  same: boolean;
  /** Changed pixels against its picture, 0..1 (when `known`). */
  fraction: number;
  now: number;
  /** When it was last told to draw in full (0: never). */
  lastFullAt: number;
  /** For "on the hour": the local hour of a time (tests pass their own). */
  hourOf?: (t: number) => number;
}

export interface Decision {
  refresh: Refresh;
  /** Why, in a word: for the log, the e2e and the client's own log. */
  reason: 'same' | 'unknown' | 'big' | 'every' | 'hour' | 'change';
}

const localHour = (t: number): number => Math.floor((t - new Date(t).getTimezoneOffset() * 60_000) / 3_600_000);

export function decide(i: RefreshInput, o: RefreshOptions): Decision {
  if (i.known && i.same) return { refresh: 'none', reason: 'same' };
  if (!i.known) return { refresh: 'full', reason: 'unknown' };
  if (o.fullAbovePct > 0 && i.fraction * 100 >= o.fullAbovePct) return { refresh: 'full', reason: 'big' };
  if (o.fullEveryMs > 0 && i.now - i.lastFullAt >= o.fullEveryMs) return { refresh: 'full', reason: 'every' };
  const hour = i.hourOf ?? localHour;
  if (o.fullOnTheHour && hour(i.now) !== hour(i.lastFullAt)) return { refresh: 'full', reason: 'hour' };
  return { refresh: 'partial', reason: 'change' };
}

/** The whole screen as a rectangle. */
export const whole = (width: number, height: number): Rect => ({ x: 0, y: 0, w: width, h: height });

/**
 * When the Kindle should ask next: the next tick of `intervalMs` counted from
 * local midnight, plus `offsetMs` (so the minute has turned and Kiosko has
 * painted it), that leaves at least `minGapMs` from now. Its own clock
 * plays no part: it is told how many seconds to sleep.
 */
export function nextAsk(now: number, intervalMs: number, offsetMs: number, minGapMs = Math.max(5_000, intervalMs * 0.15)): number {
  const tz = new Date(now).getTimezoneOffset() * 60_000;
  const local = now - tz;
  let at = Math.floor(local / intervalMs) * intervalMs + offsetMs + tz;
  while (at - now < minGapMs) at += intervalMs;
  return at;
}
