import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSocial, isGenericKey, GENERIC_HOSTS } from '../src/lib/social.js';

test('x.com and twitter.com status links give the same key', () => {
  assert.equal(normalizeSocial('https://x.com/user/status/123?s=20'), 'x:status:123');
  assert.equal(normalizeSocial('https://twitter.com/User/status/123/'), 'x:status:123');
});

test('i/web/status link', () => {
  assert.equal(normalizeSocial('https://x.com/i/web/status/123'), 'x:status:123');
});

test('community link', () => {
  assert.equal(normalizeSocial('https://x.com/i/communities/999/'), 'x:community:999');
});

test('other i/ link', () => {
  assert.equal(normalizeSocial('https://x.com/i/trending/555'), 'x:other:i/trending/555');
});

test('profile link with www and mixed case', () => {
  assert.equal(normalizeSocial('https://www.X.com/Some_User'), 'x:user:some_user');
});

test('website without scheme', () => {
  assert.equal(normalizeSocial('za-baric.vercel.app/'), 'web:za-baric.vercel.app');
});

test('website with www, query and fragment', () => {
  assert.equal(normalizeSocial('https://www.Site.io/lore/?a=1#x'), 'web:site.io/lore');
});

test('pump.fun link is generic', () => {
  const key = normalizeSocial('https://pump.fun/coin/abc');
  assert.ok(key);
  assert.equal(isGenericKey(key), true);
  assert.ok(GENERIC_HOSTS.includes('pump.fun'));
});

test('empty and unparsable values give null', () => {
  assert.equal(normalizeSocial(''), null);
  assert.equal(normalizeSocial(null), null);
  assert.equal(normalizeSocial('not a url'), null);
});

test('i/status link', () => {
  assert.equal(normalizeSocial('https://x.com/i/status/123'), 'x:status:123');
});

test('subdomain of a generic host is generic, look-alike host is not', () => {
  assert.equal(isGenericKey(normalizeSocial('https://m.youtube.com/watch?v=A')), true);
  assert.equal(isGenericKey(normalizeSocial('https://notyoutube.com/a')), false);
});
