import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePng, encodePng } from './png.ts';
import { page, sums } from './test-helpers.ts';

const levels = (n: number, seed = 7) => {
  const b = Buffer.alloc(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    b[i] = ((x >> 16) % 16) * 17;
  }
  return b;
};

test('a 4-bit grayscale PNG decodes back to the same 16 levels', () => {
  for (const [w, h] of [[600, 800], [7, 5], [1, 1], [1072, 30]] as const) {
    const px = levels(w * h, w);
    const png = encodePng(px, w, h, w, 'gray4');
    const d = decodePng(png);
    assert.equal(d.width, w);
    assert.equal(d.height, h);
    assert.equal(d.bitDepth, 4);
    assert.equal(d.colorType, 0);
    assert.deepEqual(sums(d.pixels), sums(px));
  }
});

test('an 8-bit grayscale PNG keeps every byte, also with rows padded (stride)', () => {
  const w = 600, h = 800, stride = 608;
  const padded = Buffer.alloc(stride * h, 0x55);
  const px = levels(w * h, 3);
  for (let y = 0; y < h; y++) px.copy(padded, y * stride, y * w, y * w + w);
  const d = decodePng(encodePng(padded, w, h, stride, 'gray8'));
  assert.equal(d.bitDepth, 8);
  assert.deepEqual(sums(d.pixels), sums(px));
});

test('4 bits rounds to the nearest level', () => {
  const d = decodePng(encodePng(Buffer.from([0, 8, 9, 250, 255, 136]), 6, 1, 6, 'gray4'));
  assert.deepEqual([...d.pixels], [0, 0, 17, 255, 255, 136]);
});

test('RGB from rgba drops the alpha', () => {
  const rgba = Buffer.from([255, 0, 0, 255, 0, 128, 255, 255, 1, 2, 3, 0, 9, 9, 9, 9]);
  const d = decodePng(encodePng(rgba, 2, 2, 8, 'rgb8'));
  assert.equal(d.channels, 3);
  assert.deepEqual([...d.pixels], [255, 0, 0, 0, 128, 255, 1, 2, 3, 9, 9, 9]);
});

test('a page of text on white is small: a few KB for a Kindle 4', () => {
  const px = page(600, 800, [[40, 40, 520, 120], [40, 300, 300, 30, 119], [40, 400, 200, 12]]);
  const p4 = encodePng(px, 600, 800, 600, 'gray4');
  const p8 = encodePng(px, 600, 800, 600, 'gray8');
  assert.ok(p4.length < 3000, `${p4.length}`);
  assert.ok(p8.length < 4000, `${p8.length}`);
  assert.deepEqual(sums(decodePng(p8).pixels), sums(px));
});

test('the decoder refuses what isn’t a PNG and a broken CRC', () => {
  assert.throws(() => decodePng(Buffer.from('hello')), /not a PNG/);
  const png = encodePng(page(4, 4), 4, 4, 4, 'gray8');
  png[20] = png[20]! ^ 0xff;
  assert.throws(() => decodePng(png), /CRC/);
});
