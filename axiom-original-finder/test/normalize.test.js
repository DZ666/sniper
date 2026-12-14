import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeName } from '../src/lib/normalize.js';

const same = (a, b, opts) => normalizeName(a, opts) === normalizeName(b, opts);

test('scenario: names equal up to spaces', () => {
  assert.ok(same('Lil  Doom ', 'Lil Doom'));
});

test('scenario: names differ by a character', () => {
  assert.ok(!same('Doom', 'Doom2'));
});

test('scenario: letter from another alphabet', () => {
  assert.ok(!same('Doom', 'Dооm'));
});

test('scenario: case with ignoreCase off', () => {
  assert.ok(!same('Doom', 'DOOM', { ignoreCase: false }));
});

test('scenario: case with ignoreCase on', () => {
  assert.ok(same('Doom', 'DOOM', { ignoreCase: true }));
});

test('zero-width space is removed', () => {
  assert.equal(normalizeName('Do​om'), 'Doom');
});

test('fullwidth letters are folded by NFKC', () => {
  assert.equal(normalizeName('Ｄｏｏｍ'), 'Doom');
});

test('Pray for Serbia vs Pray For Serbia depends on ignoreCase', () => {
  assert.ok(!same('Pray for Serbia', 'Pray For Serbia'));
  assert.ok(same('Pray for Serbia', 'Pray For Serbia', { ignoreCase: true }));
});

test('non-string gives empty string', () => {
  assert.equal(normalizeName(null), '');
  assert.equal(normalizeName(42), '');
});
