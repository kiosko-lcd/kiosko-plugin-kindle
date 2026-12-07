import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAILURES_PER_MINUTE, REQUESTS_PER_MINUTE, Router, join, type Route } from './server.ts';

const TOKEN = 'k1ndle-T0ken-abcdefghij';
const ok: Route = { handle: (rest) => ({ status: 200, body: `route:${rest}` }) };

function router() {
  let t = 1_000_000;
  const r = new Router(() => t);
  r.add(TOKEN, ok);
  return { r, tick: (ms: number) => (t += ms) };
}

test('only /v1/<token>/… with a known token reaches a screen', async () => {
  const { r } = router();
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next?have=x`, 'a', {})).body, 'route:next');
  assert.equal((await r.answer('HEAD', `/v1/${TOKEN}/frame.png`, 'a', {})).body, 'route:frame.png');
  assert.equal((await r.answer('GET', '/v1/wrong-token-0123456789/next', 'a', {})).status, 401);
  assert.equal((await r.answer('GET', '/v1//next', 'a', {})).status, 401);
  assert.equal((await r.answer('GET', '/v1/short/next', 'a', {})).status, 401);
  assert.equal((await r.answer('GET', '/', 'a', {})).status, 404);
  assert.equal((await r.answer('GET', '/v1/next', 'a', {})).status, 404);
  assert.equal((await r.answer('GET', `/v2/${TOKEN}/next`, 'a', {})).status, 404);
  assert.equal((await r.answer('GET', '/api/state', 'a', {})).status, 404);
});

test('GET and HEAD only, no bodies, short URLs', async () => {
  const { r } = router();
  assert.equal((await r.answer('POST', `/v1/${TOKEN}/next`, 'a', {})).status, 405);
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next`, 'a', { 'content-length': '10' })).status, 413);
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next`, 'a', { 'transfer-encoding': 'chunked' })).status, 413);
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next?x=${'a'.repeat(600)}`, 'a', {})).status, 414);
});

test('an address that keeps sending wrong tokens waits for the minute; the others don’t', async () => {
  const { r, tick } = router();
  for (let i = 0; i < FAILURES_PER_MINUTE; i++) assert.equal((await r.answer('GET', '/v1/guess-guess-guess-0000/next', 'bad', {})).status, 401);
  const blocked = await r.answer('GET', `/v1/${TOKEN}/next`, 'bad', {});
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers!['retry-after']) > 0);
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next`, 'good', {})).status, 200);
  tick(60_000);
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next`, 'bad', {})).status, 200);
});

test('so many requests a minute per address', async () => {
  const { r, tick } = router();
  for (let i = 0; i < REQUESTS_PER_MINUTE; i++) assert.equal((await r.answer('GET', `/v1/${TOKEN}/next`, 'a', {})).status, 200);
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next`, 'a', {})).status, 429);
  tick(61_000);
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next`, 'a', {})).status, 200);
});

test('a new token shuts the old one out; two screens can’t share one', async () => {
  const { r } = router();
  const other: Route = { handle: () => ({ status: 200, body: 'other' }) };
  assert.throws(() => r.add(TOKEN, other), /already uses this token/);
  r.remove(TOKEN, ok);
  r.add('a-brand-new-token-xyz0', ok);
  assert.equal((await r.answer('GET', `/v1/${TOKEN}/next`, 'a', {})).status, 401);
  assert.equal((await r.answer('GET', '/v1/a-brand-new-token-xyz0/next', 'a', {})).status, 200);
});

test('over a socket: one server for two screens, closed with the last (port 37516, this computer only)', async () => {
  const a = await join('127.0.0.1', 37516, TOKEN, ok);
  const b = await join('127.0.0.1', 37516, 'second-screen-token-000', { handle: () => ({ status: 200, headers: { 'content-type': 'text/plain' }, body: 'b' }) });
  assert.equal(a.port, 37516);
  const get = (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:37516${path}`, init);
  let res = await get(`/v1/${TOKEN}/next`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'route:next');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(await (await get('/v1/second-screen-token-000/next')).text(), 'b');
  res = await get('/v1/nope-nope-nope-nope/next');
  assert.equal(res.status, 401);
  assert.equal(await res.text(), 'error=token\n');
  res = await get(`/v1/${TOKEN}/next`, { method: 'POST', body: 'x' });
  assert.equal(res.status, 405);
  await res.text();
  a.leave();
  b.leave();
  await new Promise((r) => setTimeout(r, 50));
  await assert.rejects(get(`/v1/${TOKEN}/next`));
});
