import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isFetchableImageUrl } from '../src/lib/url-guard.js';

test('isFetchableImageUrl allows only https outside axiom.trade', () => {
  assert.equal(isFetchableImageUrl('https://ipfs.io/ipfs/x'), true);
  assert.equal(isFetchableImageUrl('http://ipfs.io/x'), false);
  assert.equal(isFetchableImageUrl('https://axiom.trade/a.png'), false);
  assert.equal(isFetchableImageUrl('https://cdn.axiom.trade/a.png'), false);
  assert.equal(isFetchableImageUrl('junk'), false);
  assert.equal(isFetchableImageUrl('https://axiom.trade.evil.com/a.png'), true);
  assert.equal(isFetchableImageUrl('https://AXIOM.trade/a.png'), false);
  assert.equal(isFetchableImageUrl('https://axiom.trade./a.png'), false);
  assert.equal(isFetchableImageUrl('https://cdn.axiom.trade./a.png'), false);
});
