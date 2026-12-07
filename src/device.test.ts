import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validate, type DeviceStatusReport } from '@kiosko/sdk';
import { capabilitiesFor, deviceOptions, screen, stateFile, statusOf, type DeviceOptions } from './device.ts';
import { decodePng } from './png.ts';
import { frame, page, parse, sums } from './test-helpers.ts';

const TOKEN = 'device-test-token-0123';

function ctxOf(options: Partial<DeviceOptions>) {
  const dir = mkdtempSync(join(tmpdir(), 'kindle-device-'));
  const statuses: DeviceStatusReport[] = [];
  const wakes: (number | null)[] = [];
  let current = frame(page(600, 800, [[10, 10, 100, 100]]), 600, 800);
  const ctx = {
    options: validate(deviceOptions, { host: '127.0.0.1', port: 37516, ...options }).value as DeviceOptions,
    screen: { id: 'hall/1', name: 'Hall', width: 600, height: 800, rotate: 0 },
    capabilities: capabilitiesFor({ model: 'auto', askOffsetMs: 5000 }),
    latest: () => current,
    paintNow: async () => current,
    wakeAt: (at: number | null) => void wakes.push(at),
    setPresence: () => {},
    setStatus: (s: DeviceStatusReport) => void statuses.push(s),
    signal: new AbortController().signal,
    dataDir: join(dir, 'data'),
    cacheDir: join(dir, 'cache'),
    log: () => {},
    locale: 'en',
  };
  return { ctx, statuses, wakes, dir, set: (f: typeof current) => (current = f) };
}

const text = (s: DeviceStatusReport) => (typeof s.message === 'string' ? s.message : (s.message as Record<string, string>).en!);

test('16 grays as raw bytes, asked for, painted a second after the minute turns; colour only for a Colorsoft chosen by hand', () => {
  assert.deepEqual(capabilitiesFor({ model: 'auto', askOffsetMs: 5000 }), { formats: ['gray8'], color: { kind: 'gray', levels: 16 }, dither: 'ordered', mode: 'pull', presence: true, leadMs: 4000 });
  assert.deepEqual(capabilitiesFor({ model: 'kcs', askOffsetMs: 5000 }).color, { kind: 'rgb' });
  assert.deepEqual(capabilitiesFor({ model: 'kcs', askOffsetMs: 5000 }).formats, ['rgba']);
  assert.equal(capabilitiesFor({ model: 'k4', askOffsetMs: 2000 }).leadMs, 1000);
});

test('no token: nothing is served; the status suggests one, the same one next time', async () => {
  const { ctx, statuses, dir } = ctxOf({});
  try {
    const h = await screen.open(ctx as never);
    assert.equal(h.close, undefined);
    const msg = text(statuses[0]!);
    assert.equal(statuses[0]!.ok, false);
    const suggestion = /: ([A-Za-z0-9_-]{22})$/.exec(msg)?.[1];
    assert.ok(suggestion, msg);
    await screen.open(ctx as never);
    assert.ok(text(statuses[1]!).endsWith(suggestion!));
    await assert.rejects(fetch(`http://127.0.0.1:37516/v1/${suggestion}/next`));
    // A token too short is refused too.
    const bad = ctxOf({ token: 'short' });
    await screen.open(bad.ctx as never);
    assert.match(text(bad.statuses[0]!), /16 to 64/);
    rmSync(bad.dir, { recursive: true, force: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('with a token: serves the Kindle over HTTP, says so (token masked) and keeps its state for the source', async () => {
  const { ctx, statuses, wakes, dir } = ctxOf({ token: TOKEN });
  const h = await screen.open(ctx as never);
  try {
    assert.match(text(statuses.at(-1)!), /^Waiting for the Kindle at http:\/\/127\.0\.0\.1:37516\/v1\/devi…\/next$/);
    for (const s of statuses) assert.ok(!text(s).includes(TOKEN), 'the token is never shown whole');
    const res = await fetch(`http://127.0.0.1:37516/v1/${TOKEN}/next?model=B00E0000AAAA0000&battery=55&charging=0&client=0.1.0`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type')!, /^text\/plain/);
    const r = parse(await res.text());
    assert.equal(r.refresh, 'full');
    assert.equal(wakes.length, 1);
    const img = await fetch(`http://127.0.0.1:37516/v1/${TOKEN}/${r.image}`);
    assert.equal(img.status, 200);
    const png = Buffer.from(await img.arrayBuffer());
    assert.deepEqual(sums(decodePng(png).pixels), sums(ctx.latest().data));
    const again = await fetch(`http://127.0.0.1:37516/v1/${TOKEN}/${r.image}`, { headers: { 'if-none-match': `"${r.etag}"` } });
    assert.equal(again.status, 304);
    const last = statuses.at(-1)!;
    assert.match(text(last), /^Kindle 4 NT \(2011\) · asked at \d\d:\d\d · battery 55 % · client 0\.1\.0 · http/);
    assert.deepEqual(last.detected, { width: 600, height: 800, rotate: 0 });
    const kept = JSON.parse(readFileSync(stateFile(ctx.cacheDir, 'hall/1'), 'utf8'));
    assert.equal(kept.battery, 55);
    assert.equal(kept.profile, 'k4');
    assert.ok(!JSON.stringify(kept).includes(TOKEN));
  } finally {
    await h.close?.();
    rmSync(dir, { recursive: true, force: true });
  }
  await assert.rejects(fetch(`http://127.0.0.1:37516/v1/${TOKEN}/next`));
});

test('the status in other languages', () => {
  const s = { screenId: 'a', screenName: 'A', profile: 'pw3', profileName: 'Kindle Paperwhite 3', detectedBy: 'code' as const, battery: 80, charging: true, client: '0.1.0', lastAskAt: Date.parse('2026-12-07T10:00:05+01:00'), lastFullAt: 0, lastRefresh: null, intervalMs: 60_000, nextAskAt: null, present: true };
  const m = statusOf(s, 'http://x/v1/abcd…/next') as Record<string, string>;
  assert.equal(m.es, 'Kindle Paperwhite 3 · pidió a las 10:00 · batería 80 % cargando · cliente 0.1.0 · http://x/v1/abcd…/next');
  for (const lang of ['en', 'es', 'de', 'zh-Hans', 'zh-Hant']) assert.ok(m[lang], lang);
});
