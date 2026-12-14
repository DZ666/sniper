import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampPos } from '../src/lib/panel-pos.js';

const size = { width: 200, height: 100 };
const viewport = { width: 1000, height: 800 };

test('clampPos keeps a position inside the window', () => {
  assert.deepEqual(clampPos({ left: 300, top: 400 }, size, viewport), { left: 300, top: 400 });
});

test('clampPos pulls a panel that went right and down back to the edge', () => {
  assert.deepEqual(clampPos({ left: 5000, top: 5000 }, size, viewport), { left: 792, top: 692 });
});

test('clampPos turns a negative position into margin', () => {
  assert.deepEqual(clampPos({ left: -50, top: -10 }, size, viewport), { left: 8, top: 8 });
});

test('clampPos puts a panel wider than the window at margin', () => {
  const pos = clampPos({ left: 100, top: 100 }, { width: 1200, height: 100 }, viewport);
  assert.equal(pos.left, 8);
  assert.equal(pos.top, 100);
});

test('clampPos returns null for non-numeric coordinates', () => {
  assert.equal(clampPos({ left: 'x', top: 1 }, size, viewport), null);
});
