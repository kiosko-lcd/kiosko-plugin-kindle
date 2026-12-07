import { test } from 'node:test';
import assert from 'node:assert/strict';
import './test-helpers.ts';
import { DEFAULT_REFRESH, decide, nextAsk } from './policy.ts';

const base = { known: true, same: false, fraction: 0.01, now: 1_000_000_000, lastFullAt: 1_000_000_000 - 60_000 };

test('nothing changed: none, even when a full refresh is due', () => {
  assert.deepEqual(decide({ ...base, same: true, lastFullAt: 0 }, DEFAULT_REFRESH), { refresh: 'none', reason: 'same' });
});

test('the Kindle doesn’t know what it shows: full', () => {
  assert.equal(decide({ ...base, known: false }, DEFAULT_REFRESH).reason, 'unknown');
});

test('a small change is partial; a big one (a new page) full', () => {
  assert.deepEqual(decide(base, DEFAULT_REFRESH), { refresh: 'partial', reason: 'change' });
  assert.deepEqual(decide({ ...base, fraction: 0.187 }, DEFAULT_REFRESH), { refresh: 'full', reason: 'big' }, 'the agenda page after the clock one, in the e2e');
  assert.equal(decide({ ...base, fraction: 0.149 }, DEFAULT_REFRESH).refresh, 'partial');
  assert.equal(decide({ ...base, fraction: 0.9 }, { ...DEFAULT_REFRESH, fullAbovePct: 0 }).refresh, 'partial');
});

test('every N minutes, with the next change', () => {
  const o = { ...DEFAULT_REFRESH, fullEveryMs: 15 * 60_000 };
  assert.equal(decide({ ...base, lastFullAt: base.now - 14 * 60_000 }, o).refresh, 'partial');
  assert.deepEqual(decide({ ...base, lastFullAt: base.now - 15 * 60_000 }, o), { refresh: 'full', reason: 'every' });
  assert.equal(decide({ ...base, lastFullAt: 0 }, { ...o, fullEveryMs: 0 }).refresh, 'partial');
});

test('on the hour: the first change of a new hour', () => {
  const o = { ...DEFAULT_REFRESH, fullEveryMs: 0, fullOnTheHour: true };
  const t = Date.parse('2026-12-07T10:00:05+01:00');
  assert.deepEqual(decide({ ...base, now: t, lastFullAt: t - 10 * 60_000 }, o), { refresh: 'full', reason: 'hour' });
  assert.equal(decide({ ...base, now: t + 60_000, lastFullAt: t }, o).refresh, 'partial');
});

test('the next request: the next minute plus the offset, by local time, never too close', () => {
  const t = Date.parse('2026-12-07T10:00:05.300+01:00');
  assert.equal(new Date(nextAsk(t, 60_000, 5_000)).toISOString(), '2026-12-07T09:01:05.000Z');
  // Asked off its beat (at :40): the next :05 is 25 s away, far enough.
  assert.equal(nextAsk(t + 34_700, 60_000, 5_000), Date.parse('2026-12-07T10:01:05+01:00'));
  // Asked at :02, just before its :05: not 3 s later, the minute after.
  assert.equal(nextAsk(Date.parse('2026-12-07T10:01:02+01:00'), 60_000, 5_000), Date.parse('2026-12-07T10:02:05+01:00'));
  // Every 5 minutes: on local five-minute marks.
  assert.equal(nextAsk(t, 300_000, 5_000), Date.parse('2026-12-07T10:05:05+01:00'));
  // Whatever the time it asks at: on whole minutes plus the offset, 9 to 69 s away.
  for (let i = 0; i < 50; i++) {
    const now = t + i * 7_919;
    const at = nextAsk(now, 60_000, 5_000);
    assert.equal((at - 5_000) % 60_000, 0);
    assert.ok(at - now >= 9_000 && at - now <= 69_000);
  }
});
