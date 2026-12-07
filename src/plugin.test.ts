import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import plugin from './index.ts';
import { VERSION } from './version.ts';

const json = (file: string) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));

test('one version everywhere: package.json, the manifest and the plugin', () => {
  const pkg = json('package.json');
  assert.equal(plugin.version, pkg.version);
  assert.equal(VERSION, pkg.version);
  assert.equal(json('kiosko-manifest.json').version, pkg.version);
  assert.equal(pkg.kiosko.id, plugin.id);
  assert.equal(pkg.kiosko.sdk, plugin.sdk);
  assert.deepEqual(pkg.kiosko.languages, plugin.languages);
  assert.deepEqual(pkg.kiosko.requires, plugin.requires);
});

test('it brings one screen and listens on the local network; nothing else', () => {
  assert.deepEqual(plugin.permissions, { screens: ['screen'], network: ['lan'] });
  assert.deepEqual((plugin.devices ?? []).map((d) => d.id), ['screen']);
  const opts = (plugin.devices![0]!.options as unknown as { props: Record<string, { secret?: boolean; risk?: unknown }> }).props;
  assert.equal(opts.token?.secret, true);
  assert.equal(opts.host?.risk, 'network');
});

test('the templates cover their page and use the plugin’s widget and widgets it lists as optional', () => {
  for (const tpl of plugin.templates ?? []) {
    for (const layout of [tpl.tall ?? [], tpl.wide]) {
      const area = layout.reduce((a, t) => a + t.w * t.h, 0);
      assert.ok(Math.abs(area - 1) < 1e-9, `${tpl.id} covers the page: ${area}`);
      for (const tile of layout)
        for (const w of tile.widgets) {
          const id = typeof w === 'string' ? w : w[0];
          assert.ok(id === 'status' || (plugin.optional ?? []).includes(id), `${tpl.id}: ${id}`);
        }
    }
  }
});
