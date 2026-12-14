import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isCandidate, isOldEnough, loreMatch, judgeCandidate, imageMatch, pickOriginal } from '../src/lib/match.js';
import { toTokenInfo } from '../src/background/sources/pumpfun.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/pumpfun-search.json', import.meta.url), 'utf8'));
const tokens = fixture.items.map(toTokenInfo);
const byMint = (prefix) => tokens.find((t) => t.mint.startsWith(prefix));
const newTok = byMint('ESmap');
const opts = { descriptionThreshold: 0.6 };

const DAY = 24 * 60 * 60 * 1000;
function tok(overrides) {
  return {
    mint: 'NEW',
    name: 'Doom',
    symbol: 'DOOM',
    description: '',
    imageUrl: '',
    twitter: '',
    website: '',
    createdAt: 1_000_000_000_000,
    marketCapUsd: null,
    ...overrides,
  };
}

// Fixture: ESmap is the new token.

test('N4uH with the same createdAt is not a candidate', () => {
  assert.equal(isCandidate(newTok, byMint('N4uH')), false);
});

test('OrigFixture is a candidate with confirmed lore by tweet and website', () => {
  const cand = byMint('OrigFixture');
  assert.equal(isCandidate(newTok, cand), true);
  const lore = loreMatch(newTok, cand, opts);
  assert.equal(lore.confirmed, true);
  assert.ok(lore.reasons.includes('tweet'));
  assert.ok(lore.reasons.includes('website'));
});

test('Fh2t is a candidate without confirmed lore', () => {
  const cand = byMint('Fh2t');
  assert.equal(isCandidate(newTok, cand), true);
  assert.equal(loreMatch(newTok, cand, opts).confirmed, false);
});

test('UxentoFixture: candidate only with ignoreCase, lore not confirmed', () => {
  const cand = byMint('UxentoFixture');
  assert.equal(isCandidate(newTok, cand), false);
  assert.equal(isCandidate(newTok, cand, { ignoreCase: true }), true);
  assert.equal(loreMatch(newTok, cand, opts).confirmed, false);
});

test('8fNY: candidate only with ignoreCase, lore not confirmed', () => {
  const cand = byMint('8fNY');
  assert.equal(isCandidate(newTok, cand), false);
  assert.equal(isCandidate(newTok, cand, { ignoreCase: true }), true);
  assert.equal(loreMatch(newTok, cand, opts).confirmed, false);
});

test('EmptyFixture is a candidate without confirmed lore', () => {
  const cand = byMint('EmptyFixture');
  assert.equal(isCandidate(newTok, cand), true);
  assert.equal(loreMatch(newTok, cand, opts).confirmed, false);
});

test('new token is never its own candidate', () => {
  assert.equal(isCandidate(newTok, newTok), false);
});

test('pickOriginal on fixture picks OrigFixture with no others', () => {
  const scored = tokens
    .filter((c) => isCandidate(newTok, c))
    .map((c) => ({ ...c, ...loreMatch(newTok, c, opts), image: 'unknown' }));
  const { original, others } = pickOriginal(scored);
  assert.equal(original.mint, byMint('OrigFixture').mint);
  assert.deepEqual(others, []);
});

// Requirement: lore confirmation scenarios.

test('scenario: same tweet', () => {
  const a = tok({ twitter: 'https://x.com/user/status/123?s=20' });
  const b = tok({ mint: 'OLD', twitter: 'https://twitter.com/User/status/123' });
  const lore = loreMatch(a, b, opts);
  assert.equal(lore.confirmed, true);
  assert.ok(lore.reasons.includes('tweet'));
});

test('scenario: same description text', () => {
  const text = 'The legendary doom cat returns to reclaim the throne of all memes on solana';
  const a = tok({ description: text, twitter: 'https://x.com/a/status/1' });
  const b = tok({ mint: 'OLD', description: `${text} forever`, twitter: 'https://x.com/b/status/2' });
  const lore = loreMatch(a, b, opts);
  assert.equal(lore.confirmed, true);
  assert.ok(lore.reasons.some((r) => r.startsWith('description:')));
});

test('scenario: same author, different tweet', () => {
  const a = tok({ twitter: 'https://x.com/Zeeko__Dev/status/111' });
  const b = tok({ mint: 'OLD', twitter: 'https://x.com/Zeeko__Dev/status/222' });
  assert.equal(loreMatch(a, b, opts).confirmed, false);
});

test('scenario: launcher template in description', () => {
  const a = tok({ description: 'Launched on discord.gg/uxento', twitter: 'https://x.com/a/status/1' });
  const b = tok({ mint: 'OLD', description: 'Launched on discord.gg/uxento', twitter: 'https://x.com/b/status/2' });
  assert.equal(loreMatch(a, b, opts).confirmed, false);
});

test('scenario: namesake with different lore', () => {
  const a = tok({
    description: 'A brave orange cat climbs every tall mountain during winter storms',
    website: 'https://one.example.org',
  });
  const b = tok({
    mint: 'OLD',
    description: 'Quick lizards paint purple murals beside quiet riverside villages nightly',
    website: 'https://two.example.org',
  });
  assert.equal(loreMatch(a, b, opts).confirmed, false);
});

test('scenario: generic domain does not count', () => {
  const a = tok({ website: 'https://pump.fun' });
  const b = tok({ mint: 'OLD', website: 'https://pump.fun' });
  assert.equal(loreMatch(a, b, opts).confirmed, false);
});

test('scenario: short description', () => {
  const a = tok({ description: 'to the moon', twitter: 'https://x.com/a/status/1' });
  const b = tok({ mint: 'OLD', description: 'to the moon', twitter: 'https://x.com/b/status/2' });
  assert.equal(loreMatch(a, b, opts).confirmed, false);
});

test('same X profile confirms only when neither token links a post', () => {
  const a = tok({ twitter: 'https://x.com/DoomDev' });
  const b = tok({ mint: 'OLD', twitter: 'https://twitter.com/doomdev/' });
  const lore = loreMatch(a, b, opts);
  assert.equal(lore.confirmed, true);
  assert.ok(lore.reasons.includes('profile'));

  const c = tok({ mint: 'OLD2', twitter: 'https://x.com/doomdev', website: 'https://x.com/doomdev/status/5' });
  assert.equal(loreMatch(a, c, opts).confirmed, false);
});

// Requirement: choosing the original.

test('scenario: several confirmed candidates, earliest wins', () => {
  const now = 2_000_000_000_000;
  const scored = [
    tok({ mint: 'D8', createdAt: now - 8 * DAY, confirmed: true, reasons: ['tweet'], image: 'unknown' }),
    tok({ mint: 'D60', createdAt: now - 60 * DAY, confirmed: true, reasons: ['tweet'], image: 'unknown' }),
    tok({ mint: 'D30', createdAt: now - 30 * DAY, confirmed: true, reasons: ['tweet'], image: 'unknown' }),
    tok({ mint: 'X', createdAt: now - 90 * DAY, confirmed: false, reasons: [], image: 'unknown' }),
  ];
  const { original, others } = pickOriginal(scored);
  assert.equal(original.mint, 'D60');
  assert.deepEqual(others.map((o) => o.mint), ['D30', 'D8']);
});

// Requirement: original age filter.

const NOW = 2_000_000_000_000;
const HOUR = 60 * 60 * 1000;

test('scenario: fresh clone is filtered out', () => {
  const n = tok({ createdAt: NOW });
  assert.equal(isOldEnough(n, tok({ mint: 'OLD', createdAt: NOW - 10 * HOUR }), { minAgeDays: 7 }), false);
});

test('scenario: young but complete', () => {
  const n = tok({ createdAt: NOW });
  assert.equal(isOldEnough(n, tok({ mint: 'OLD', createdAt: NOW - 2 * DAY, complete: true }), { minAgeDays: 7 }), true);
});

test('isOldEnough: exactly 7 days passes', () => {
  const n = tok({ createdAt: NOW });
  assert.equal(isOldEnough(n, tok({ mint: 'OLD', createdAt: NOW - 7 * DAY }), { minAgeDays: 7 }), true);
});

test('isOldEnough: minAgeDays 0 passes any earlier candidate', () => {
  const n = tok({ createdAt: NOW });
  assert.equal(isOldEnough(n, tok({ mint: 'OLD', createdAt: NOW - 1 }), { minAgeDays: 0 }), true);
});

test('scenario: paid Dex profile ranks first', () => {
  const scored = [
    tok({ mint: 'D60', createdAt: NOW - 60 * DAY, confirmed: true, reasons: ['tweet'], image: 'unknown', dexPaid: false }),
    tok({ mint: 'D8', createdAt: NOW - 8 * DAY, confirmed: true, reasons: ['tweet'], image: 'unknown', dexPaid: true }),
  ];
  assert.equal(pickOriginal(scored).original.mint, 'D8');
});

test('complete ranks above an older not complete candidate', () => {
  const scored = [
    tok({ mint: 'OLD', createdAt: NOW - 60 * DAY, confirmed: true, reasons: ['tweet'], image: 'unknown' }),
    tok({ mint: 'BONDED', createdAt: NOW - 8 * DAY, confirmed: true, reasons: ['tweet'], image: 'unknown', complete: true }),
  ];
  assert.equal(pickOriginal(scored).original.mint, 'BONDED');
});

test('scenario: at most two more matches', () => {
  const scored = [1, 2, 3, 4, 5].map((i) =>
    tok({ mint: `C${i}`, createdAt: NOW - i * 10 * DAY, confirmed: true, reasons: ['tweet'], image: 'unknown' }),
  );
  const { original, others } = pickOriginal(scored);
  assert.equal(original.mint, 'C5');
  assert.equal(others.length, 2);
});

test('equal createdAt: same image ranks above different', () => {
  const scored = [
    tok({ mint: 'A', createdAt: 1, confirmed: true, reasons: [], image: 'different' }),
    tok({ mint: 'B', createdAt: 1, confirmed: true, reasons: [], image: 'same' }),
  ];
  assert.equal(pickOriginal(scored).original.mint, 'B');
});

test('imageMatch thresholds', () => {
  assert.equal(imageMatch(0b1111n, 0b1111n), 'same');
  assert.equal(imageMatch(0n, 0b111111n), 'similar');
  assert.equal(imageMatch(0n, (1n << 11n) - 1n), 'different');
  assert.equal(imageMatch(null, 1n), 'unknown');
});

// Section 20: only Solana candidates; a bonded homonym is confirmed without shared lore.

test('isCandidate: EVM address is not a candidate', () => {
  const n = tok({ createdAt: NOW });
  const evm = tok({ mint: `0x${'ab12'.repeat(10)}`, createdAt: NOW - 30 * DAY });
  assert.equal(isCandidate(n, evm), false);
});

// Section 21: three age thresholds (lore 7, bonded without lore 14, name only 30 days).

function noLore(overrides) {
  return tok({ mint: 'OLD', twitter: 'https://x.com/b/status/2', website: 'https://two.example.org', ...overrides });
}
const noLoreNew = () => tok({ createdAt: NOW, twitter: 'https://x.com/a/status/1', website: 'https://one.example.org' });
const loreNew = () => tok({ createdAt: NOW, twitter: 'https://x.com/a/status/1' });
const loreCand = (overrides) => tok({ mint: 'OLD', twitter: 'https://x.com/a/status/1', ...overrides });

test('judgeCandidate: bonded candidate without shared lore, 60 days old, is confirmed as bonded', () => {
  const r = judgeCandidate(noLoreNew(), noLore({ createdAt: NOW - 60 * DAY, complete: true }), opts);
  assert.equal(r.confirmed, true);
  assert.equal(r.lore, false);
  assert.ok(r.reasons.includes('bonded'));
});

test('judgeCandidate: not bonded candidate without shared lore, 20 days old, is not confirmed', () => {
  const r = judgeCandidate(noLoreNew(), noLore({ createdAt: NOW - 20 * DAY, complete: false }), opts);
  assert.equal(r.confirmed, false);
  assert.ok(!r.reasons.includes('bonded'));
});

test('judgeCandidate: bonded candidate without shared lore, 1 minute old, is not confirmed', () => {
  const r = judgeCandidate(noLoreNew(), noLore({ createdAt: NOW - 60 * 1000, complete: true }), opts);
  assert.equal(r.confirmed, false);
});

test('judgeCandidate: bonded candidate without shared lore, exactly 14 days old, is confirmed', () => {
  const r = judgeCandidate(noLoreNew(), noLore({ createdAt: NOW - 14 * DAY, complete: true }), opts);
  assert.equal(r.confirmed, true);
  assert.equal(r.lore, false);
  assert.ok(r.reasons.includes('bonded'));
});

test('judgeCandidate: name only, exactly 30 days old, is confirmed as name-only', () => {
  const r = judgeCandidate(noLoreNew(), noLore({ createdAt: NOW - 30 * DAY }), opts);
  assert.equal(r.confirmed, true);
  assert.equal(r.lore, false);
  assert.ok(r.reasons.includes('name-only'));
});

test('judgeCandidate: name only, 29 days old, is not confirmed', () => {
  const r = judgeCandidate(noLoreNew(), noLore({ createdAt: NOW - 29 * DAY }), opts);
  assert.equal(r.confirmed, false);
});

test('judgeCandidate: shared lore, 10 hours old, not bonded, is not confirmed', () => {
  const r = judgeCandidate(loreNew(), loreCand({ createdAt: NOW - 10 * HOUR }), opts);
  assert.equal(r.confirmed, false);
});

test('judgeCandidate: shared lore, 2 days old, bonded, is confirmed with lore', () => {
  const r = judgeCandidate(loreNew(), loreCand({ createdAt: NOW - 2 * DAY, complete: true }), opts);
  assert.equal(r.confirmed, true);
  assert.equal(r.lore, true);
  assert.ok(r.reasons.includes('tweet'));
  assert.ok(r.reasons.includes('bonded'));
});

test('judgeCandidate: shared tweet, 2 days, not bonded, minAgeNameDays 0 -> confirmed with lore, no name-only', () => {
  const r = judgeCandidate(loreNew(), loreCand({ createdAt: NOW - 2 * DAY }), {
    ...opts,
    minOriginalAgeDays: 7,
    minAgeNameDays: 0,
  });
  assert.equal(r.confirmed, true);
  assert.equal(r.lore, true);
  assert.ok(!r.reasons.includes('name-only'));
});

test('pickOriginal: lore 10 days beats name only 300 days (both not bonded, no Dex)', () => {
  const n = loreNew();
  const scored = [
    { ...noLore({ mint: 'NAME', createdAt: NOW - 300 * DAY }), image: 'unknown' },
    { ...loreCand({ mint: 'LORE', createdAt: NOW - 10 * DAY }), image: 'unknown' },
  ].map((c) => ({ ...c, ...judgeCandidate(n, c, opts) }));
  assert.equal(scored[0].confirmed, true);
  assert.equal(scored[1].confirmed, true);
  assert.equal(pickOriginal(scored).original.mint, 'LORE');
});
