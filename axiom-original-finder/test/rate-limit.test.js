import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../src/lib/rate-limit.js';

test('21st acquire in the window waits until a slot frees up', async () => {
  let t = 0;
  const sleeps = [];
  const limiter = createRateLimiter({
    max: 20,
    windowMs: 60000,
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
  });
  for (let i = 0; i < 20; i++) await limiter.acquire();
  assert.deepEqual(sleeps, []);
  t = 1000;
  await limiter.acquire();
  assert.deepEqual(sleeps, [59000]);
  assert.equal(t, 60000);
});
