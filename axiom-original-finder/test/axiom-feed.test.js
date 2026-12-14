import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rowFromProps, parseMcText, parseFeesText, isSolanaRow } from '../src/lib/axiom-feed.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/axiom-rows.json', import.meta.url), 'utf8'));

test('first row gives mcUsd 9780 and name', () => {
  const { tokenProps, metricProps } = fixture.rows[0];
  const row = rowFromProps(tokenProps, metricProps);
  assert.equal(row.mcUsd, 9780);
  assert.equal(row.name, 'Pray for Serbia');
  assert.equal(row.mint, 'ESmap9deS3ui78q8gsVTAGEPNTp5uHSPnFRoFy99pump');
});

test('fifth row has no marketCap', () => {
  const { tokenProps, metricProps } = fixture.rows[4];
  assert.equal(rowFromProps(tokenProps, metricProps).mcUsd, null);
});

test('empty props give null', () => {
  assert.equal(rowFromProps({}, []), null);
});

test('parseMcText reads K, M, B and plain amounts', () => {
  assert.equal(parseMcText('MC$12.6K'), 12600);
  assert.equal(parseMcText('$8.73K'), 8730);
  assert.equal(parseMcText('MC $1.02M'), 1020000);
  assert.equal(parseMcText('$950'), 950);
  assert.equal(parseMcText('$1,234'), 1234);
  assert.equal(parseMcText('$1.2B'), 1200000000);
  assert.equal(parseMcText('MC$12.6k'), 12600);
});

test('parseMcText gives null for unparsable text', () => {
  assert.equal(parseMcText('MC'), null);
  assert.equal(parseMcText('MC$—'), null);
  assert.equal(parseMcText(''), null);
  assert.equal(parseMcText(null), null);
});

test('parseFeesText reads fees text', () => {
  assert.equal(parseFeesText('F6.96'), 6.96);
  assert.equal(parseFeesText('F 2.559'), 2.559);
  assert.equal(parseFeesText('F1.2K'), 1200);
  assert.equal(parseFeesText('F13'), 13);
});

test('parseFeesText gives null for unparsable text', () => {
  assert.equal(parseFeesText('F'), null);
  assert.equal(parseFeesText('TX12'), null);
  assert.equal(parseFeesText('MC$5K'), null);
  assert.equal(parseFeesText('f6.96'), null);
  assert.equal(parseFeesText(null), null);
});

test('rowFromProps reads feesSol from the fees metric', () => {
  const tokenProps = fixture.rows[0].tokenProps;
  const row = rowFromProps(tokenProps, [
    { metric: 'marketCap', value: 9780 },
    { metric: 'fees', value: 2.559 },
  ]);
  assert.equal(row.feesSol, 2.559);
  assert.equal(row.mcUsd, 9780);
  assert.equal(rowFromProps(tokenProps, [{ metric: 'marketCap', value: 9780 }]).feesSol, null);
  assert.equal(rowFromProps(tokenProps, [{ metric: 'fees', value: NaN }]).feesSol, null);
});

test('isSolanaRow keeps only Solana rows', () => {
  const sol = 'ESmap9deS3ui78q8gsVTAGEPNTp5uHSPnFRoFy99pump';
  assert.equal(isSolanaRow({ mint: sol, chain: 'sol' }), true);
  assert.equal(isSolanaRow({ mint: sol, chain: 'base' }), false);
  assert.equal(isSolanaRow({ mint: '0x' + 'ab'.repeat(20) }), false);
  const { tokenProps, metricProps } = fixture.rows[0];
  const row = rowFromProps(tokenProps, metricProps);
  assert.equal(isSolanaRow({ mint: row.mint }), true);
  assert.equal(isSolanaRow(null), false);
});
