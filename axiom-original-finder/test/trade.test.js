import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseList, sameTicker, validateTrade, tradeTarget, amountText } from '../src/lib/trade.js';

const MINT = '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr';
const SETTINGS = { buyAmountsSol: [0.1, 0.3], sellPercents: [25, 50, 100] };

test('parseList', () => {
  assert.deepEqual(parseList('0.1, 0.3'), [0.1, 0.3]);
  assert.deepEqual(parseList(''), []);
  assert.deepEqual(parseList('   '), []);
  assert.deepEqual(parseList('25;50 100'), [25, 50, 100]);
  assert.equal(parseList('0,3abc'), null);
  assert.equal(parseList('-1'), null);
  assert.equal(parseList('.5'), null);
});

test('sameTicker', () => {
  assert.equal(sameTicker('$MCAT', 'mcat'), true);
  assert.equal(sameTicker(' MCAT ', '$mcat'), true);
  assert.equal(sameTicker('$', ''), false);
  assert.equal(sameTicker('MCAT', 'MCAT2'), false);
  assert.equal(sameTicker('MCAT', null), false);
  assert.equal(sameTicker(1, 1), false);
});

test('validateTrade accepts orders from settings', () => {
  assert.deepEqual(validateTrade({ side: 'buy', mint: MINT, ticker: ' MCAT ', amount: 0.3 }, SETTINGS), {
    ok: true,
    order: { side: 'buy', mint: MINT, ticker: 'MCAT', amount: 0.3 },
  });
  assert.equal(validateTrade({ side: 'sell', mint: MINT, ticker: 'MCAT', amount: 100 }, SETTINGS).ok, true);
});

test('validateTrade rejects bad orders', () => {
  const ok = { side: 'buy', mint: MINT, ticker: 'MCAT', amount: 0.1 };
  const bad = [
    { ...ok, side: 'swap' },
    { ...ok, mint: 'not-a-mint' },
    { ...ok, mint: 123 },
    { ...ok, ticker: 'MC AT' },
    { ...ok, ticker: '' },
    { ...ok, ticker: 'X'.repeat(21) },
    { ...ok, amount: '0.1' },
    { ...ok, amount: 0.2 },
    { ...ok, side: 'sell', amount: 0.1 },
    { ...ok, side: 'sell', amount: 30 },
  ];
  for (const m of bad) {
    const r = validateTrade(m, SETTINGS);
    assert.equal(r.ok, false, JSON.stringify(m));
    assert.equal(typeof r.reason, 'string');
  }
  assert.equal(validateTrade(ok, {}).ok, false);
  assert.equal(validateTrade(null, SETTINGS).ok, false);
});

test('tradeTarget', () => {
  const token = { mint: 'NEW', ticker: 'NEWT' };
  assert.deepEqual(tradeTarget({ status: 'found', original: { mint: 'ORIG', symbol: 'OG' }, token }), {
    mint: 'ORIG',
    ticker: 'OG',
  });
  assert.equal(tradeTarget({ status: 'found', original: { mint: 'ORIG', name: 'x' }, token }), null);
  assert.deepEqual(tradeTarget({ status: 'not_found', original: null, dexPaid: true, token }), {
    mint: 'NEW',
    ticker: 'NEWT',
  });
  assert.equal(tradeTarget({ status: 'not_found', original: null, dexPaid: false, token }), null);
  assert.equal(tradeTarget({ status: 'not_found', original: null, token }), null);
  assert.equal(tradeTarget({ status: 'not_found', dexPaid: true, token: { mint: 'NEW', ticker: '' } }), null);
  const clone = { mint: 'NEW', ticker: 'CLONE' };
  assert.equal(
    tradeTarget({ status: 'found', original: { mint: 'ORIG', name: 'x' }, dexPaid: true, token: clone }),
    null,
  );
  assert.equal(
    tradeTarget({ status: 'found', original: { mint: 'ORIG', name: 'x', symbol: '' }, dexPaid: true, token: clone }),
    null,
  );
});

test('amountText', () => {
  assert.equal(amountText('buy', 0.1), '0.1 SOL');
  assert.equal(amountText('sell', 50), '50%');
});
