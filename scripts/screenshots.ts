/**
 * The widget's pictures for the README and the store (docs/status*.png),
 * painted by Kiosko's own compositor with its sample data, in the ink
 * theme a Kindle gets. The pages in docs/kindle-*.png are not painted here:
 * they are what scripts/e2e-sandbox.sh's simulated Kindles received.
 *
 *   node --conditions=source scripts/screenshots.ts
 */
import { writeFileSync } from 'node:fs';
import { Registry, composeWidget, normalize } from '@kiosko/core';
import { inkTheme } from '@kiosko/sdk';
import core from '@kiosko/plugin-core';
import plugin from '../src/index.ts';

const registry = new Registry();
registry.add(core);
registry.add(plugin);
const theme = inkTheme({ kind: 'gray', levels: 16 });
const now = Date.parse('2026-12-07T09:41:00');

const shots: [string, number, number, string][] = [
  ['status.png', 360, 60, 'en'],
  ['status-small.png', 200, 40, 'es'],
];
for (const [file, width, height, locale] of shots) {
  const cfg = normalize({ locale });
  const r = composeWidget({ cfg, registry, theme, type: 'kindle/status', width, height, now });
  writeFileSync(new URL(`../docs/${file}`, import.meta.url), r.canvas.toBuffer('image/png'));
  console.log(`docs/${file}`);
}
