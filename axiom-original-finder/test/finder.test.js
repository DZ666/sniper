import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFinder } from '../src/background/finder.js';
import { toTokenInfo } from '../src/background/sources/pumpfun.js';
import { DEFAULTS } from '../src/lib/settings.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/pumpfun-search.json', import.meta.url), 'utf8'));
const tokens = fixture.items.map(toTokenInfo);
const NEW = tokens.find((t) => t.mint.startsWith('ESmap'));
const row = { mint: NEW.mint, name: NEW.name, ticker: NEW.symbol, mcUsd: 9780 };

function makeSource(items, { getToken = async () => null } = {}) {
  const src = {
    searchCalls: 0,
    async searchByName() {
      src.searchCalls++;
      return items;
    },
    getToken,
  };
  return src;
}

const hashImage = async () => 0x0f0f0f0f0f0f0f0fn;
// The fixture tokens are minutes or days apart; these tests check matching, not the age filter.
const ANY_AGE = { ...DEFAULTS, minOriginalAgeDays: 0 };

const DAY = 24 * 60 * 60 * 1000;
const T = 2_000_000_000_000;
function tok(overrides) {
  return {
    mint: 'NEW',
    name: 'Doom',
    symbol: 'DOOM',
    description: '',
    imageUrl: '',
    twitter: 'https://x.com/doom/status/1',
    website: '',
    createdAt: T,
    marketCapUsd: null,
    complete: false,
    ...overrides,
  };
}
const doomRow = { mint: 'NEW', name: 'Doom', ticker: 'DOOM', mcUsd: 9000 };

test('finds OrigFixture', async () => {
  const finder = createFinder({ source: makeSource(tokens), hashImage });
  const r = await finder.findOriginal(row, ANY_AGE);
  assert.equal(r.status, 'found');
  assert.ok(r.original.mint.startsWith('OrigFixture'));
  assert.equal(r.original.image, 'same');
  assert.deepEqual(r.others, []);
  assert.equal(typeof r.ms, 'number');
});

test('without OrigFixture: not_found with 2 homonyms', async () => {
  const items = tokens.filter((t) => !t.mint.startsWith('OrigFixture'));
  const finder = createFinder({ source: makeSource(items), hashImage });
  const r = await finder.findOriginal(row, ANY_AGE);
  assert.equal(r.status, 'not_found');
  assert.equal(r.original, null);
  assert.equal(r.homonyms, 2);
});

test('getToken returned null: no_data', async () => {
  const items = tokens.filter((t) => t.mint !== NEW.mint);
  const finder = createFinder({ source: makeSource(items), hashImage });
  const r = await finder.findOriginal(row, DEFAULTS);
  assert.equal(r.status, 'no_data');
});

test('source throws source_down: status source_down', async () => {
  const source = {
    async searchByName() {
      throw new Error('source_down');
    },
    async getToken() {
      throw new Error('source_down');
    },
  };
  const finder = createFinder({ source, hashImage });
  const r = await finder.findOriginal(row, DEFAULTS);
  assert.equal(r.status, 'source_down');
});

test('second call with the same name within 2 minutes uses the cache', async () => {
  let t = 1_000_000;
  const source = makeSource(tokens);
  const finder = createFinder({ source, hashImage, now: () => t });
  await finder.findOriginal(row, DEFAULTS);
  t += 1 * 60 * 1000;
  await finder.findOriginal(row, DEFAULTS);
  assert.equal(source.searchCalls, 1);
  t += 2 * 60 * 1000;
  await finder.findOriginal(row, DEFAULTS);
  assert.equal(source.searchCalls, 2);
});

test('5 simultaneous calls: at most 3 active', async () => {
  let active = 0;
  let maxActive = 0;
  const source = {
    async searchByName() {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 20));
      active--;
      return tokens;
    },
    async getToken() {
      return null;
    },
  };
  const finder = createFinder({ source, hashImage });
  const rows = ['A', 'B', 'C', 'D', 'E'].map((name) => ({ ...row, name }));
  const results = await Promise.all(rows.map((r) => finder.findOriginal(r, DEFAULTS)));
  assert.equal(results.length, 5);
  assert.equal(maxActive, 3);
});

test('two simultaneous calls with the same name search once', async () => {
  const source = makeSource(tokens);
  const finder = createFinder({ source, hashImage });
  await Promise.all([finder.findOriginal(row, DEFAULTS), finder.findOriginal(row, DEFAULTS)]);
  assert.equal(source.searchCalls, 1);
});

test('a failed search is cached for 60 s', async () => {
  let t = 1_000_000;
  let calls = 0;
  const source = {
    async searchByName() {
      calls++;
      if (calls === 1) throw new Error('source_down');
      return tokens;
    },
    async getToken() {
      return null;
    },
  };
  const finder = createFinder({ source, hashImage, now: () => t });
  const r1 = await finder.findOriginal(row, ANY_AGE);
  assert.equal(r1.status, 'source_down');
  const r2 = await finder.findOriginal(row, ANY_AGE);
  assert.equal(r2.status, 'source_down');
  assert.equal(calls, 1);
  t += 61 * 1000;
  const r3 = await finder.findOriginal(row, ANY_AGE);
  assert.equal(r3.status, 'found');
  assert.equal(calls, 2);
});

test('a clone younger than 7 days is neither the original nor a homonym', async () => {
  const items = [
    tok(),
    tok({ mint: 'CLONE', createdAt: T - 10 * 60 * 60 * 1000 }),
    tok({ mint: 'YOUNG', createdAt: T - 2 * DAY, twitter: 'https://x.com/other/status/9' }),
    tok({ mint: 'OLD', createdAt: T - 30 * DAY }),
  ];
  const finder = createFinder({ source: makeSource(items), hashImage });
  const r = await finder.findOriginal(doomRow, { ...DEFAULTS, checkImage: false });
  assert.equal(r.status, 'found');
  assert.equal(r.original.mint, 'OLD');
  assert.deepEqual(r.others, []);
  assert.equal(r.homonyms, 0);
});

test('dex: a paid younger confirmed candidate becomes the original', async () => {
  const items = [tok(), tok({ mint: 'D60', createdAt: T - 60 * DAY }), tok({ mint: 'D8', createdAt: T - 8 * DAY })];
  const dex = { isProfilePaid: async (mint) => mint === 'D8' };
  const finder = createFinder({ source: makeSource(items), hashImage, dex });
  const r = await finder.findOriginal(doomRow, { ...DEFAULTS, checkImage: false });
  assert.equal(r.original.mint, 'D8');
  assert.equal(r.original.dexPaid, true);
  assert.deepEqual(r.others.map((o) => o.mint), ['D60']);
});

test('dex that throws does not break the search', async () => {
  const items = [tok(), tok({ mint: 'D60', createdAt: T - 60 * DAY }), tok({ mint: 'D8', createdAt: T - 8 * DAY })];
  const dex = {
    isProfilePaid: async () => {
      throw new Error('boom');
    },
  };
  const finder = createFinder({ source: makeSource(items), hashImage, dex });
  const r = await finder.findOriginal(doomRow, { ...DEFAULTS, checkImage: false });
  assert.equal(r.status, 'found');
  assert.equal(r.original.mint, 'D60');
  assert.equal(r.original.dexPaid, null);
});

test('bonded homonym without shared lore beats a younger one with the same website', async () => {
  const items = [
    tok({ website: 'https://github.com/a/b' }),
    tok({
      mint: 'A',
      createdAt: T - 60 * DAY,
      complete: true,
      twitter: 'https://x.com/other/status/7',
      website: 'https://other.example.org',
    }),
    tok({ mint: 'B', createdAt: T - 30 * DAY, complete: false, twitter: '', website: 'https://github.com/a/b' }),
  ];
  const finder = createFinder({ source: makeSource(items), hashImage });
  const r = await finder.findOriginal(doomRow, { ...DEFAULTS, checkImage: false });
  assert.equal(r.status, 'found');
  assert.equal(r.original.mint, 'A');
  assert.ok(r.original.reasons.includes('bonded'));
  assert.equal(r.others[0].mint, 'B');
});

test('dex: a paid lore match is checked even behind 7 older bonded homonyms', async () => {
  const bonded = [400, 399, 398, 397, 396, 395, 394].map((d) =>
    tok({ mint: `B${d}`, createdAt: T - d * DAY, complete: true, twitter: `https://x.com/other/status/${d}` }),
  );
  const items = [tok(), ...bonded, tok({ mint: 'PAID', createdAt: T - 20 * DAY, complete: true })];
  const dex = { isProfilePaid: async (mint) => mint === 'PAID' };
  const finder = createFinder({ source: makeSource(items), hashImage, dex });
  const r = await finder.findOriginal(doomRow, { ...DEFAULTS, checkImage: false });
  assert.equal(r.original.mint, 'PAID');
  assert.equal(r.original.dexPaid, true);
});

test('dex: a paid not bonded lore match is checked behind 6 bonded homonyms', async () => {
  const bonded = [400, 399, 398, 397, 396, 395].map((d) =>
    tok({ mint: `B${d}`, createdAt: T - d * DAY, complete: true, twitter: `https://x.com/other/status/${d}` }),
  );
  const items = [tok(), ...bonded, tok({ mint: 'PAID', createdAt: T - 20 * DAY, complete: false })];
  const dex = { isProfilePaid: async (mint) => mint === 'PAID' };
  const finder = createFinder({ source: makeSource(items), hashImage, dex });
  const r = await finder.findOriginal(doomRow, { ...DEFAULTS, checkImage: false });
  assert.equal(r.original.mint, 'PAID');
  assert.equal(r.original.dexPaid, true);
});

test('dex: a paid bonded homonym is checked behind 6 older name-only homonyms and an older bonded one', async () => {
  const nameOnly = [400, 399, 398, 397, 396, 395].map((d) =>
    tok({ mint: `N${d}`, createdAt: T - d * DAY, complete: false, twitter: `https://x.com/other/status/${d}` }),
  );
  const items = [
    tok(),
    ...nameOnly,
    tok({ mint: 'BONDEDOLD', createdAt: T - 100 * DAY, complete: true, twitter: 'https://x.com/other/status/100' }),
    tok({ mint: 'BONDEDPAID', createdAt: T - 60 * DAY, complete: true, twitter: 'https://x.com/other/status/60' }),
  ];
  const dex = { isProfilePaid: async (mint) => mint === 'BONDEDPAID' };
  const finder = createFinder({ source: makeSource(items), hashImage, dex });
  const r = await finder.findOriginal(doomRow, DEFAULTS);
  assert.equal(r.original.mint, 'BONDEDPAID');
  assert.equal(r.original.dexPaid, true);
});

test('images are compared for at most 6 confirmed candidates', async () => {
  const bonded = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) =>
    tok({
      mint: `B${i}`,
      createdAt: T - (100 + i) * DAY,
      complete: true,
      twitter: `https://x.com/other/status/${i}`,
      imageUrl: `https://img.example/${i}.png`,
    }),
  );
  const items = [tok({ imageUrl: 'https://img.example/new.png' }), ...bonded];
  let calls = 0;
  const countingHash = async () => {
    calls++;
    return 0x0f0f0f0f0f0f0f0fn;
  };
  const finder = createFinder({ source: makeSource(items), hashImage: countingHash });
  const r = await finder.findOriginal(doomRow, { ...DEFAULTS, checkImage: true });
  assert.equal(r.status, 'found');
  assert.ok(calls <= 7, `hashImage called ${calls} times`);
});
