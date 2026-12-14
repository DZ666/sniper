import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pushEntry } from '../src/lib/log.js';

test('pushEntry on 100 entries drops the oldest', () => {
  const entries = Array.from({ length: 100 }, (_, i) => ({ id: 99 - i })); // newest first
  const next = pushEntry(entries, { id: 100 });
  assert.equal(next.length, 100);
  assert.equal(next[0].id, 100);
  assert.equal(next[99].id, 1);
  assert.ok(!next.some((e) => e.id === 0));
  assert.equal(entries.length, 100);
});

function fakeStorage() {
  const data = {};
  const tick = () => new Promise((r) => setTimeout(r, 1));
  return {
    data,
    async get(defaults) {
      await tick();
      const out = {};
      for (const [k, v] of Object.entries(defaults)) out[k] = k in data ? structuredClone(data[k]) : v;
      return out;
    },
    async set(items) {
      await tick();
      Object.assign(data, structuredClone(items));
    },
    async remove(keys) {
      await tick();
      for (const k of [].concat(keys)) delete data[k];
    },
  };
}

test('concurrent writes are serialized; setUnparsed overwrites; clear removes both keys', async () => {
  const storage = fakeStorage();
  globalThis.chrome = { storage: { local: storage } };
  const log = await import('../src/lib/log.js');

  await Promise.all([log.append({ id: 1 }), log.append({ id: 2 }), log.append({ id: 3 })]);
  assert.equal(storage.data.log.length, 3);

  await log.setUnparsed(5);
  await log.setUnparsed(5);
  const u = await log.readUnparsed();
  assert.equal(u.n, 5);
  assert.equal(typeof u.at, 'number');

  await log.clear();
  assert.deepEqual(await log.readAll(), []);
  assert.equal((await log.readUnparsed()).n, 0);
});
