import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROFILES, chooseProfile, detect, deviceCode, profileById } from './profiles.ts';

test('every model the brief names has a profile, with its panel upright', () => {
  for (const id of ['k2', 'dx', 'k3', 'k4', 'k4b', 'kt', 'pw1', 'pw2', 'pw3', 'pw4', 'pw5', 'pw6', 'kt2', 'kt3', 'kt4', 'kt5', 'kv', 'koa', 'koa2', 'koa3', 'ks', 'kcs']) assert.ok(profileById(id), id);
  for (const p of PROFILES) {
    assert.ok(p.width <= p.height, `${p.id} upright`);
    assert.ok(p.ppi >= 150 && p.ppi <= 300, p.id);
    assert.ok(p.codes.length > 0, p.id);
    if (!p.width) assert.ok(p.unsure, `${p.id}: an unknown size says so`);
  }
  assert.equal(profileById('k4')!.width, 600);
  assert.equal(profileById('k4')!.height, 800);
  assert.equal(profileById('k4')!.touch, false);
  assert.equal(profileById('k4')!.wake, 'mxc_rtc');
  assert.equal(profileById('pw3')!.width, 1072);
  assert.equal(profileById('kcs')!.color, true);
  assert.equal(PROFILES.filter((p) => p.color).every((p) => p.id.startsWith('kcs') || p.id === 'kscs'), true);
});

test('no device code belongs to two models', () => {
  const seen = new Map<string, string>();
  for (const p of PROFILES) for (const c of p.codes) {
    assert.ok(!seen.has(c), `${c}: ${seen.get(c)} and ${p.id}`);
    assert.match(c, p.id === 'k2' || p.id === 'dx' || p.id === 'dxg' || p.id === 'k3' || p.id === 'k4' || p.id === 'k4b' || p.id === 'kt' || p.id === 'pw1' || p.id === 'pw2' || p.id === 'kt2' || p.id === 'kv' ? /^[0-9A-F]{2}$/ : /^[0-9A-Z]{3}$/);
    seen.set(c, p.id);
  }
});

test('the device code from a serial number, as KOReader and FBInk read it', () => {
  assert.equal(deviceCode('B00E1234567890AB'), '0E'); // Kindle 4 NT
  assert.equal(deviceCode('9023123456789012'), '23'); // Kindle 4 black, the other old prefix
  assert.equal(deviceCode('G090G1ABCDEF1234'), '0G1'); // Paperwhite 3
  assert.equal(deviceCode('g0912345'), '123');
  assert.equal(deviceCode('0e'), '0E');
  assert.equal(deviceCode('0T1'), '0T1');
  assert.equal(deviceCode('B0'), 'B0');
  assert.equal(deviceCode('../etc'), null);
  assert.equal(deviceCode(''), null);
  assert.equal(deviceCode('G09'), 'G09');
});

test('detection: by the code first, by the framebuffer’s size (either way round) else', () => {
  const k4 = detect({ code: 'B00E00000000AAAA' });
  assert.equal(k4.profile?.id, 'k4');
  assert.equal(k4.by, 'code');
  assert.equal(detect({ code: 'G090G1000000AAAA' }).profile?.id, 'pw3');
  assert.equal(detect({ code: 'G0922D000000AAAA' }).profile?.id, 'kt5');
  assert.equal(detect({ code: '3H9' }).profile?.id, 'kcs');
  const size = detect({ code: 'B0ZZ0000', fb: { width: 1448, height: 1072 } });
  assert.equal(size.by, 'size');
  assert.equal(size.profile?.width, 1072);
  assert.equal(detect({ fb: { width: 600, height: 800 } }).profile?.id, 'k2', 'the oldest of the 600×800 ones');
  assert.deepEqual(detect({ fb: { width: 123, height: 456 } }), { profile: null, by: 'none', code: null });
  assert.equal(detect({}).by, 'none');
});

test('a model chosen in the options wins over the one detected', () => {
  const pw3 = profileById('pw3')!;
  assert.equal(chooseProfile('auto', pw3)?.id, 'pw3');
  assert.equal(chooseProfile('k4', pw3)?.id, 'k4');
  assert.equal(chooseProfile('auto', null), null);
  assert.equal(chooseProfile('nonsense', pw3)?.id, 'pw3');
});
