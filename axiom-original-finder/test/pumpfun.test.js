import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toTokenInfo, createPumpfun } from '../src/background/sources/pumpfun.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/pumpfun-search.json', import.meta.url), 'utf8'));
const noSleep = async () => {};

function okResponse(data) {
  return { ok: true, status: 200, json: async () => data };
}

function fakeCoins(n, prefix) {
  return Array.from({ length: n }, (_, i) => ({ mint: `${prefix}${i}`, name: 'X', created_timestamp: i }));
}

test('toTokenInfo maps every fixture record', () => {
  for (const raw of fixture.items) {
    const t = toTokenInfo(raw);
    assert.deepEqual(t, {
      mint: raw.mint,
      name: raw.name,
      symbol: raw.symbol,
      description: raw.description ?? '',
      imageUrl: raw.image_uri,
      twitter: raw.twitter ?? '',
      website: raw.website ?? '',
      createdAt: raw.created_timestamp,
      marketCapUsd: raw.usd_market_cap ?? null,
      complete: raw.complete === true,
    });
  }
  const fh2t = toTokenInfo(fixture.items.find((it) => it.mint.startsWith('Fh2t')));
  assert.equal(fh2t.description, '');
});

test('toTokenInfo sets complete only for complete: true', () => {
  assert.equal(toTokenInfo({ mint: 'A', complete: true }).complete, true);
  assert.equal(toTokenInfo({ mint: 'A' }).complete, false);
});

test('searchByName makes 2 requests when the first DESC page is shorter than 50', async () => {
  const urls = [];
  const src = createPumpfun({
    fetchImpl: async (url) => {
      urls.push(url);
      return okResponse(fixture.items);
    },
    sleep: noSleep,
  });
  const result = await src.searchByName('Pray for Serbia');
  assert.equal(urls.length, 2);
  assert.ok(urls[0].includes('order=DESC') && urls[0].includes('offset=0'));
  assert.ok(urls[1].includes('order=ASC') && urls[1].includes('offset=0'));
  assert.ok(urls.every((u) => u.startsWith('https://frontend-api-v3.pump.fun/coins/search-unrestricted?')));
  assert.ok(urls[0].includes('searchTerm=Pray%20for%20Serbia'));
  assert.equal(result.length, fixture.items.length);
});

test('searchByName makes 3 requests when the first DESC page has exactly 50', async () => {
  const urls = [];
  const src = createPumpfun({
    fetchImpl: async (url) => {
      urls.push(url);
      if (url.includes('order=DESC') && url.includes('offset=0')) return okResponse(fakeCoins(50, 'a'));
      if (url.includes('order=DESC') && url.includes('offset=50')) return okResponse(fakeCoins(10, 'b'));
      return okResponse(fakeCoins(50, 'a'));
    },
    sleep: noSleep,
  });
  const result = await src.searchByName('X');
  assert.equal(urls.length, 3);
  assert.equal(result.length, 60);
});

test('error then success returns the result', async () => {
  let calls = 0;
  const sleeps = [];
  const src = createPumpfun({
    fetchImpl: async () => {
      calls++;
      if (calls === 1) throw new Error('network');
      return okResponse(fixture.items);
    },
    sleep: async (ms) => sleeps.push(ms),
  });
  const tok = await src.getToken(fixture.items[0].mint);
  assert.equal(tok.mint, fixture.items[0].mint);
  assert.equal(calls, 2);
  assert.deepEqual(sleeps, [2000]);
});

test('two errors give source_down', async () => {
  let calls = 0;
  const src = createPumpfun({
    fetchImpl: async () => {
      calls++;
      return { ok: false, status: 503, json: async () => ({}) };
    },
    sleep: noSleep,
  });
  await assert.rejects(src.getToken('abc'), { message: 'source_down' });
  assert.equal(calls, 2);
});

test('empty answer is not an error', async () => {
  const src = createPumpfun({ fetchImpl: async () => okResponse([]), sleep: noSleep });
  assert.equal(await src.getToken('abc'), null);
});

test('limiter.acquire is called before each request', async () => {
  let acquired = 0;
  const src = createPumpfun({
    fetchImpl: async () => okResponse([]),
    limiter: { acquire: async () => { acquired++; } },
    sleep: noSleep,
  });
  await src.searchByName('X');
  assert.equal(acquired, 2);
});

test('two 200 answers with a non-array body give source_down', async () => {
  let calls = 0;
  const src = createPumpfun({
    fetchImpl: async () => {
      calls++;
      return okResponse({ error: 'x' });
    },
    sleep: noSleep,
  });
  await assert.rejects(src.getToken('abc'), { message: 'source_down' });
  assert.equal(calls, 2);
});
