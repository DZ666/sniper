import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePaid, createDexscreener } from '../src/background/sources/dexscreener.js';

function okResponse(data) {
  return { ok: true, status: 200, json: async () => data };
}

test('parsePaid: approved token profile order is paid', () => {
  assert.equal(parsePaid({ orders: [{ type: 'tokenProfile', status: 'approved' }], boosts: [] }), true);
});

test('parsePaid: no orders is not paid', () => {
  assert.equal(parsePaid({ orders: [], boosts: [] }), false);
});

test('parsePaid: processing order is not paid', () => {
  assert.equal(parsePaid({ orders: [{ type: 'tokenProfile', status: 'processing' }], boosts: [] }), false);
});

test('parsePaid: older array form with an approved order is paid', () => {
  assert.equal(parsePaid([{ type: 'tokenProfile', status: 'approved' }]), true);
});

test('parsePaid: unknown body is null', () => {
  assert.equal(parsePaid({}), null);
  assert.equal(parsePaid(null), null);
});

test('isProfilePaid: HTTP 500 gives null', async () => {
  const dex = createDexscreener({ fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }) });
  assert.equal(await dex.isProfilePaid('M'), null);
});

test('isProfilePaid: cached for 2 minutes', async () => {
  let t = 1_000_000;
  let calls = 0;
  const urls = [];
  const dex = createDexscreener({
    fetchImpl: async (url) => {
      calls++;
      urls.push(url);
      return okResponse({ orders: [{ type: 'tokenProfile', status: 'approved' }], boosts: [] });
    },
    now: () => t,
  });
  assert.equal(await dex.isProfilePaid('M'), true);
  assert.equal(urls[0], 'https://api.dexscreener.com/orders/v1/solana/M');
  t += 1 * 60 * 1000;
  assert.equal(await dex.isProfilePaid('M'), true);
  assert.equal(calls, 1);
  t += 2 * 60 * 1000;
  assert.equal(await dex.isProfilePaid('M'), true);
  assert.equal(calls, 2);
});

test('isProfilePaid: two simultaneous calls make one request', async () => {
  let calls = 0;
  const dex = createDexscreener({
    fetchImpl: async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      return okResponse({ orders: [], boosts: [] });
    },
  });
  const [a, b] = await Promise.all([dex.isProfilePaid('M'), dex.isProfilePaid('M')]);
  assert.equal(a, false);
  assert.equal(b, false);
  assert.equal(calls, 1);
});
