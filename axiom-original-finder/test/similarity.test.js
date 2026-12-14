import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { descriptionSimilarity } from '../src/lib/similarity.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/pumpfun-search.json', import.meta.url), 'utf8'));
const byMint = (prefix) => fixture.items.find((it) => it.mint.startsWith(prefix));

test('identical descriptions of ESmap and N4uH give 1', () => {
  assert.equal(descriptionSimilarity(byMint('ESmap').description, byMint('N4uH').description), 1);
});

test('description with an appended phrase stays >= 0.8', () => {
  const d = byMint('ESmap').description;
  assert.ok(descriptionSimilarity(d, `${d} Join us!`) >= 0.8);
});

test('different texts of 8+ words give < 0.3', () => {
  const a = 'A brave orange cat climbs every tall mountain during winter storms';
  const b = 'Quick lizards paint purple murals beside quiet riverside villages nightly';
  assert.ok(descriptionSimilarity(a, b) < 0.3);
});

test('launcher template against itself gives 0', () => {
  assert.equal(descriptionSimilarity('Launched on discord.gg/uxento', 'Launched on discord.gg/uxento'), 0);
});

test('short text against itself gives 0', () => {
  assert.equal(descriptionSimilarity('to the moon', 'to the moon'), 0);
});

test('null and empty give 0', () => {
  assert.equal(descriptionSimilarity(null, ''), 0);
});
