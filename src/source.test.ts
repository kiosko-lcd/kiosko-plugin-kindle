import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceAlerts } from '@kiosko/sdk/testing';
import { kindlesSource, readKindles } from './source.ts';

test('reads what each Kindle screen keeps, and skips what it can’t read', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kindle-source-'));
  try {
    assert.deepEqual(readKindles(dir), { kindles: [] });
    mkdirSync(join(dir, 'kindles'));
    writeFileSync(join(dir, 'kindles', 'hall.json'), JSON.stringify({ screenId: 'hall', screenName: 'Hall', profile: 'k4', profileName: 'Kindle 4 NT (2011)', battery: 50, charging: false, client: '0.1.0', lastAskAt: 5, present: true }));
    writeFileSync(join(dir, 'kindles', 'half.json'), '{"screenId":');
    writeFileSync(join(dir, 'kindles', 'other.txt'), 'x');
    assert.deepEqual(readKindles(dir).kindles, [{ screenId: 'hall', screenName: 'Hall', model: 'Kindle 4 NT (2011)', battery: 50, charging: false, client: '0.1.0', lastAskAt: 5, present: true }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a low battery that isn’t charging alerts; charging, absent or with the alert off, not', () => {
  const row = { screenId: 'desk', screenName: 'Desk', model: null, battery: 12, client: null, lastAskAt: 1, present: true };
  const [a] = sourceAlerts(kindlesSource, { data: { kindles: [{ ...row, charging: false }] }, options: { batteryWarn: 20 } });
  assert.equal(a?.level, 'warn');
  assert.equal((a?.title as Record<string, string>).es, 'Kindle «Desk»: batería al 12 %');
  assert.deepEqual(sourceAlerts(kindlesSource, { data: { kindles: [{ ...row, charging: true }] }, options: { batteryWarn: 20 } }), []);
  assert.deepEqual(sourceAlerts(kindlesSource, { data: { kindles: [{ ...row, charging: false, present: false }] }, options: { batteryWarn: 20 } }), []);
  assert.deepEqual(sourceAlerts(kindlesSource, { data: { kindles: [{ ...row, charging: false }] }, options: { batteryWarn: 0 } }), []);
  assert.equal(sourceAlerts(kindlesSource, { data: { kindles: [{ ...row, charging: false }] }, options: { batteryWarn: 20, batteryAlert: 15 } })[0]?.level, 'critical');
});
