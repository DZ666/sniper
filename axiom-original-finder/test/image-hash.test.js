import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dhashFromPixels, bytesToDataUrl } from '../src/background/image-hash.js';

const W = 9;
const H = 8;

function image(lum) {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const v = lum(x, y);
      rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

function distance(a, b) {
  let x = a ^ b;
  let n = 0;
  while (x > 0n) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

// A gradient that is not monotonic across the row: a strictly monotonic horizontal
// gradient gives an all-ones or all-zeros hash, which D6 maps to null.
const gradient = (x, y) => 40 + 25 * Math.abs(x - 2) + 3 * y;
const mirrored = (x, y) => gradient(W - 1 - x, y);

test('identical arrays give distance 0', () => {
  const a = dhashFromPixels(image(gradient), W, H);
  const b = dhashFromPixels(image(gradient), W, H);
  assert.equal(typeof a, 'bigint');
  assert.equal(distance(a, b), 0);
});

test('horizontally mirrored gradient gives distance > 10', () => {
  const a = dhashFromPixels(image(gradient), W, H);
  const b = dhashFromPixels(image(mirrored), W, H);
  assert.equal(typeof b, 'bigint');
  assert.ok(distance(a, b) > 10);
});

test('solid image gives null', () => {
  assert.equal(dhashFromPixels(image(() => 128), W, H), null);
});

test('bytesToDataUrl encodes a small array', () => {
  assert.equal(bytesToDataUrl(new Uint8Array([104, 105]), 'image/png'), 'data:image/png;base64,aGk=');
});

test('bytesToDataUrl round-trips 100 000 bytes', () => {
  const bytes = new Uint8Array(100000);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + 7) & 0xff;
  const prefix = 'data:image/png;base64,';
  const url = bytesToDataUrl(bytes, 'image/png');
  assert.ok(url.startsWith(prefix));
  const decoded = Buffer.from(url.slice(prefix.length), 'base64');
  assert.deepEqual(new Uint8Array(decoded), bytes);
});
