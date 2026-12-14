import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  entryCells,
  unparsedText,
  visibleEntries,
  statusText,
  cardEntries,
  cardKey,
  CARD_MAX_AGE_MS,
} from '../src/lib/log-format.js';

test('entryCells for a found entry', () => {
  const mint = 'Ab/c+1';
  const cells = entryCells({
    at: 0,
    token: { mint: 'X', name: 'Dog', ticker: 'DOG', mcUsd: 6000 },
    status: 'found',
    original: { mint, name: 'Dog' },
    homonyms: 0,
    ms: 120,
  });
  assert.equal(cells.length, 6);
  assert.equal(cells[1].text, 'Dog ($DOG)');
  assert.equal(cells[1].href, 'https://axiom.trade/token/X');
  assert.equal(cells[1].copy, 'X');
  assert.equal(cells[2].text, '$6000');
  assert.equal(cells[3].text, 'оригинал найден');
  assert.equal(cells[4].text, 'Dog');
  assert.equal(cells[4].href, `https://axiom.trade/token/${encodeURIComponent(mint)}`);
  assert.equal(cells[4].copy, mint);
  assert.equal(cells[5].text, '120');
});

test('entryCells for a not_found entry', () => {
  const cells = entryCells({
    at: 0,
    token: { mint: 'X', name: 'Dog', ticker: 'DOG', mcUsd: 6000 },
    status: 'not_found',
    original: null,
    homonyms: 3,
    ms: 50,
  });
  assert.equal(cells.length, 6);
  assert.equal(cells[3].text, 'оригинал не найден, однофамильцев: 3');
  assert.equal(cells[1].href, 'https://axiom.trade/token/X');
  assert.equal(cells[1].copy, 'X');
  assert.equal(cells[4].href, undefined);
  assert.equal(cells[4].copy, undefined);
  assert.equal(cells[4].text, '');
});

test('entryCells without a token mint gives no link or copy for the token', () => {
  const cells = entryCells({ at: 0, token: { name: 'Dog', ticker: 'DOG' }, status: 'no_data', original: null });
  assert.equal(cells[1].href, undefined);
  assert.equal(cells[1].copy, undefined);
});

test('cardEntries keeps found and paid-Dex entries, fresh and not dismissed, at most 5 in order', () => {
  const now = 10 * CARD_MAX_AGE_MS;
  const mk = (i, extra) => ({ at: now - i * 1000, token: { mint: 'T' + i }, ...extra });
  const found = mk(1, { status: 'found', original: { mint: 'O1' } });
  const dex = mk(2, { status: 'not_found', dexPaid: true });
  const plain = mk(3, { status: 'not_found', dexPaid: false });
  const old = { at: now - CARD_MAX_AGE_MS - 1, token: { mint: 'OLD' }, status: 'found', original: { mint: 'O' } };
  const closed = mk(4, { status: 'found', original: { mint: 'O4' } });
  const rest = [5, 6, 7, 8].map((i) => mk(i, { status: 'found', original: { mint: 'O' + i } }));
  const entries = [found, dex, plain, old, closed, ...rest];
  const got = cardEntries(entries, now, [cardKey(closed)]);
  assert.deepEqual(got, [found, dex, rest[0], rest[1], rest[2]]);
  assert.equal(cardEntries([found], now, null).length, 1);
  assert.equal(cardEntries([old, plain], now, []).length, 0);
});

test('unparsedText without snapshot', () => {
  assert.equal(unparsedText({ n: 0, at: null }), 'нет данных');
});

test('visibleEntries hides entries without an original or a paid Dex profile', () => {
  const found = { status: 'found', dexPaid: null };
  const notFound = { status: 'not_found', dexPaid: false };
  const down = { status: 'source_down', dexPaid: null };
  const paid = { status: 'not_found', dexPaid: true };
  const entries = [found, notFound, down, paid];
  assert.deepEqual(visibleEntries(entries, false), [found, paid]);
  assert.deepEqual(visibleEntries(entries, true), entries);
});

test('statusText marks a paid Dex profile', () => {
  assert.equal(statusText({ status: 'found', dexPaid: true }), 'оригинал найден, Dex оплачен');
  assert.equal(statusText({ status: 'not_found', homonyms: 2, dexPaid: true }), 'оригинал не найден, однофамильцев: 2, Dex оплачен');
  assert.equal(statusText({ status: 'found', dexPaid: false }), 'оригинал найден');
});
