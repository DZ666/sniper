import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createThresholdTracker } from '../src/lib/threshold.js';

test('scenario: threshold crossed fires once', () => {
  const t = createThresholdTracker();
  assert.equal(t.update('m', 4800, 5000), false);
  assert.equal(t.update('m', 5100, 5000), true);
  assert.equal(t.update('m', 5200, 5000), false);
});

test('scenario: repeated crossing does not fire again', () => {
  const t = createThresholdTracker();
  assert.equal(t.update('m', 5100, 5000), true);
  assert.equal(t.update('m', 4000, 5000), false);
  assert.equal(t.update('m', 6000, 5000), false);
});

test('scenario: token below threshold', () => {
  const t = createThresholdTracker();
  assert.equal(t.update('m', 3340, 5000), false);
  assert.equal(t.has('m'), true);
});

test('scenario: threshold changed on the fly', () => {
  const t = createThresholdTracker();
  t.update('m', 3340, 5000);
  t.update('fired', 6000, 5000);
  assert.deepEqual(t.recheck(3000), ['m']);
  assert.deepEqual(t.recheck(3000), []);
});
