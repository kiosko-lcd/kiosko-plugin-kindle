import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePng } from './png.ts';
import { DEFAULT_REFRESH } from './policy.ts';
import { KindleScreen, parseClient, type ScreenOptions } from './screen.ts';
import { fakeHooks, frame, page, parse, sums } from './test-helpers.ts';

const OPTS: ScreenOptions = { ...DEFAULT_REFRESH, model: 'auto', depth: 'auto', intervalMs: 60_000, askOffsetMs: 5_000 };
const T0 = Date.parse('2026-12-07T10:00:05+01:00');
const K4 = 'B00E1234567890AB';

function setup(o: Partial<ScreenOptions> = {}) {
  const { h, hooks } = fakeHooks(T0);
  h.current = frame(page(600, 800, [[50, 50, 200, 100]]), 600, 800);
  const s = new KindleScreen({ ...OPTS, ...o }, hooks, { id: 'hall', name: 'Hall' });
  const ask = async (q: Record<string, string> = {}) => {
    const r = await s.handle('next', new URLSearchParams(q), { ifNoneMatch: undefined, head: false });
    assert.equal(r.status, 200);
    return parse(String(r.body));
  };
  return { h, s, ask };
}

test('the first request: painted now, drawn in full, told to come back at the next minute', async () => {
  const { h, s, ask } = setup();
  const r = await ask({ model: K4, battery: '87', charging: '1', client: '0.1.0' });
  assert.equal(h.paints, 1, 'nothing was painted for it yet: paintNow');
  assert.equal(r.v, '1');
  assert.equal(r.refresh, 'full');
  assert.equal(r.reason, 'unknown');
  assert.match(r.etag!, /^[0-9a-f]{16}8$/);
  assert.equal(r.image, `frame/${r.etag}.png`);
  assert.equal(r.format, 'png8');
  assert.deepEqual([r.width, r.height, r.x, r.y, r.w, r.h], ['600', '800', '0', '0', '600', '800']);
  assert.equal(r.sleep, '60');
  assert.equal(r.model, 'k4');
  assert.deepEqual(h.wakes, [T0 + 60_000]);
  assert.deepEqual(h.presence, ['present']);
  const st = h.states.at(-1)!;
  assert.equal(st.battery, 87);
  assert.equal(st.charging, true);
  assert.equal(st.client, '0.1.0');
  assert.equal(st.profileName, 'Kindle 4 NT (2011)');
  assert.equal(st.detectedBy, 'code');
  assert.equal(s.profile?.id, 'k4');
  // The picture it names, as the Kindle gets it.
  const img = await s.handle(r.image!, new URLSearchParams(), { ifNoneMatch: undefined, head: false });
  assert.equal(img.status, 200);
  assert.equal(img.headers!['content-type'], 'image/png');
  assert.equal(img.headers!.etag, `"${r.etag}"`);
  const d = decodePng(img.body as Buffer);
  assert.deepEqual([d.width, d.height, d.bitDepth], [600, 800, 8]);
  assert.deepEqual(sums(d.pixels), sums(h.current!.data));
  assert.equal(Number(r.bytes), (img.body as Buffer).length);
});

test('a minute later, nothing changed: none; the frame painted for it is used, not painted again', async () => {
  const { h, ask } = setup();
  const first = await ask({ model: K4 });
  h.t = T0 + 60_000 + 300;
  const r = await ask({ model: K4, have: first.etag! });
  assert.equal(h.paints, 1);
  assert.equal(r.refresh, 'none');
  assert.equal(r.etag, first.etag);
  assert.equal(r.sleep, '60');
});

test('the clock ticks: partial, with the rectangle that changed', async () => {
  const { h, ask } = setup();
  const first = await ask({ model: K4 });
  h.t = T0 + 60_000;
  h.current = frame(page(600, 800, [[50, 50, 200, 100], [300, 20, 40, 30]]), 600, 800);
  const r = await ask({ model: K4, have: first.etag! });
  assert.equal(r.refresh, 'partial');
  assert.deepEqual([r.x, r.y, r.w, r.h], ['300', '20', '40', '30']);
  assert.notEqual(r.etag, first.etag);
});

test('a new page: full; and a full refresh every 15 min with the next change', async () => {
  const { h, ask } = setup();
  let have = (await ask({ model: K4 })).etag!;
  h.t += 60_000;
  h.current = frame(page(600, 800, [[0, 0, 600, 500]]), 600, 800);
  let r = await ask({ have });
  assert.deepEqual([r.refresh, r.reason], ['full', 'big']);
  have = r.etag!;
  const fulls: string[] = [];
  for (let i = 1; i <= 16; i++) {
    h.t += 60_000;
    h.current = frame(page(600, 800, [[0, 0, 600, 500], [10, 600, 10 + i, 20]]), 600, 800);
    r = await ask({ have });
    have = r.etag!;
    if (r.refresh === 'full') fulls.push(`${i}:${r.reason}`);
    else assert.equal(r.refresh, 'partial');
  }
  assert.deepEqual(fulls, ['15:every']);
});

test('a Kindle that sends a picture Kiosko no longer has, or none, is drawn in full', async () => {
  const { h, ask } = setup();
  await ask();
  h.t += 60_000;
  assert.equal((await ask({ have: '0123456789abcdef8' })).reason, 'unknown');
  h.t += 60_000;
  assert.equal((await ask({ have: 'not an etag' })).reason, 'unknown');
});

test('asked off its beat (or after a long sleep): painted now', async () => {
  const { h, ask } = setup();
  await ask();
  h.t = T0 + 20_000; // early: Kiosko paints only before the wake it was told
  await ask();
  assert.equal(h.paints, 2);
  h.t = T0 + 10 * 60_000; // long after
  await ask();
  assert.equal(h.paints, 3);
});

test('nothing painted yet: told to wait and ask again soon', async () => {
  const { h, ask } = setup();
  h.current = null;
  const r = await ask();
  assert.deepEqual([r.refresh, r.reason, r.sleep], ['none', 'waiting', '10']);
});

test('ETag: the same picture again is a 304; a picture too old is gone', async () => {
  const { h, s, ask } = setup();
  const r = await ask();
  const again = await s.handle(`frame/${r.etag}.png`, new URLSearchParams(), { ifNoneMatch: `"${r.etag}"`, head: false });
  assert.equal(again.status, 304);
  assert.equal(again.body, undefined);
  const latest = await s.handle('frame.png', new URLSearchParams(), { ifNoneMatch: 'W/"other", "' + r.etag + '"', head: false });
  assert.equal(latest.status, 304);
  for (let i = 0; i < 4; i++) {
    h.t += 60_000;
    h.current = frame(page(600, 800, [[i * 10, 0, 5, 5]]), 600, 800);
    await ask();
  }
  assert.equal((await s.handle(`frame/${r.etag}.png`, new URLSearchParams(), { ifNoneMatch: undefined, head: false })).status, 404);
  assert.equal((await s.handle('frame/../../etc/passwd', new URLSearchParams(), { ifNoneMatch: undefined, head: false })).status, 404);
  assert.equal((await s.handle('anything', new URLSearchParams(), { ifNoneMatch: undefined, head: false })).status, 404);
});

test('4 bits when asked; the Paperwhite found out from its serial; a model forced in the options', async () => {
  const a = setup({ depth: '4' });
  const r = await a.ask({ model: 'G090G1000000AAAA' });
  assert.equal(r.format, 'png4');
  assert.match(r.etag!, /4$/);
  assert.equal(r.model, 'pw3');
  const b = setup({ model: 'k4' });
  assert.equal((await b.ask({ model: 'G090G1000000AAAA' })).model, 'k4');
  assert.equal(b.h.states.at(-1)!.detectedBy, 'option');
  const c = setup();
  assert.equal((await c.ask({ fb: '758x1024' })).model, 'pw1');
});

test('absent after three missed minutes; present again when it asks', async () => {
  const { h, s, ask } = setup();
  await ask();
  h.t += 2 * 60_000;
  s.tick();
  assert.deepEqual(h.presence, ['present']);
  h.t += 2 * 60_000;
  s.tick();
  assert.deepEqual(h.presence, ['present', 'absent']);
  assert.equal(h.wakes.at(-1), null, 'Kiosko stops painting for it');
  assert.equal(s.state.present, false);
  await ask();
  assert.deepEqual(h.presence, ['present', 'absent', 'present']);
});

test('what the client says is checked: nothing odd is kept', () => {
  assert.deepEqual(parseClient(new URLSearchParams('model=b00e1&battery=101&charging=maybe&client=$(reboot)&fb=600x800')), { code: 'B00E1', fb: { width: 600, height: 800 }, battery: null, charging: null, client: null });
  assert.deepEqual(parseClient(new URLSearchParams('battery=5&charging=0&client=0.1.0-k4&fb=1x2')), { code: null, fb: null, battery: 5, charging: false, client: '0.1.0-k4' });
});

test('a short interval is raised to 30 s', async () => {
  const { ask } = setup({ intervalMs: 1_000 });
  assert.ok(Number((await ask()).sleep) >= 30);
});
