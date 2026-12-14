// Original-token finder: search, candidates, lore, image, pick (design D5, D7).
import { normalizeName } from '../lib/normalize.js';
import { isCandidate, judgeCandidate, imageMatch, pickOriginal } from '../lib/match.js';

const CACHE_TTL_MS = 2 * 60 * 1000;
const FAIL_TTL_MS = 60 * 1000;
const MAX_DEX_CHECKS = 6;
const MAX_DEX_NAME_CHECKS = 3;
const MAX_IMAGE_CHECKS = 6;
const MAX_ACTIVE = 3;

// dex is optional: { isProfilePaid(mint) } -> true | false | null.
export function createFinder({ source, hashImage, dex, now = Date.now }) {
  const cache = new Map(); // normalized name -> { at, ttl?, promise }
  let active = 0;
  const waiting = [];

  async function withSlot(fn) {
    // A released slot is handed directly to the next waiter, so `active` never exceeds MAX_ACTIVE.
    if (active >= MAX_ACTIVE) await new Promise((resolve) => waiting.push(resolve));
    else active++;
    try {
      return await fn();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  }

  async function safeHash(url) {
    if (!hashImage || !url) return null;
    try {
      return await hashImage(url);
    } catch {
      return null;
    }
  }

  async function safePaid(mint) {
    try {
      return await dex.isProfilePaid(mint);
    } catch {
      return null;
    }
  }

  function searchCached(name) {
    const key = normalizeName(name, { ignoreCase: true });
    const hit = cache.get(key);
    if (hit && now() - hit.at < (hit.ttl ?? CACHE_TTL_MS)) return hit.promise;
    // The promise is cached at start so concurrent searches for one name share one request.
    // A failed search stays cached as a rejected promise for FAIL_TTL_MS (design D7).
    const entry = { at: now(), promise: null };
    entry.promise = Promise.resolve()
      .then(() => source.searchByName(name))
      .catch((err) => {
        entry.ttl = FAIL_TTL_MS;
        entry.at = now();
        throw err;
      });
    // Separate chain so the cached rejected promise is never reported as unhandled.
    entry.promise.catch(() => {});
    cache.set(key, entry);
    return entry.promise;
  }

  async function run(row, settings) {
    const items = await searchCached(row.name);
    let newTok = items.find((t) => t.mint === row.mint) ?? null;
    if (!newTok) newTok = await source.getToken(row.mint);
    if (!newTok) return { status: 'no_data', original: null, others: [], homonyms: 0 };

    const scored = items
      .filter((cand) => isCandidate(newTok, cand, { ignoreCase: settings.ignoreCase }))
      .map((cand) => ({
        ...cand,
        ...judgeCandidate(newTok, cand, {
          descriptionThreshold: settings.descriptionThreshold,
          minOriginalAgeDays: settings.minOriginalAgeDays ?? 7,
          minAgeBondedDays: settings.minAgeBondedDays ?? 14,
          minAgeNameDays: settings.minAgeNameDays ?? 30,
        }),
        image: 'unknown',
      }));

    const confirmed = scored.filter((s) => s.confirmed);
    for (const c of confirmed) c.dexPaid = null;
    if (dex && confirmed.length) {
      // Ask DexScreener about confirmed candidates in three groups, each earliest first: shared lore
      // (up to MAX_DEX_CHECKS), bonded without lore (up to MAX_DEX_CHECKS) and name only (up to
      // MAX_DEX_NAME_CHECKS), at most 15 in all, so old homonyms cannot crowd out the rest (design D4, D5).
      const byAge = [...confirmed].sort((a, b) => a.createdAt - b.createdAt);
      const hasLore = (c) => c.lore === true;
      const lore = byAge.filter(hasLore).slice(0, MAX_DEX_CHECKS);
      const bonded = byAge.filter((c) => !hasLore(c) && c.complete === true).slice(0, MAX_DEX_CHECKS);
      const nameOnly = byAge.filter((c) => !hasLore(c) && c.complete !== true).slice(0, MAX_DEX_NAME_CHECKS);
      await Promise.all(
        [...lore, ...bonded, ...nameOnly].map(async (c) => {
          c.dexPaid = await safePaid(c.mint);
        }),
      );
    }

    if (settings.checkImage && confirmed.length) {
      // Compare images only for the first MAX_IMAGE_CHECKS confirmed candidates in pick order
      // without the image key (paid Dex, then bonded, then lore, then earliest); the rest stay 'unknown'.
      const top = [...confirmed]
        .sort((a, b) => {
          const paid = (b.dexPaid === true) - (a.dexPaid === true);
          if (paid !== 0) return paid;
          const complete = (b.complete === true) - (a.complete === true);
          if (complete !== 0) return complete;
          const lore = (b.lore === true) - (a.lore === true);
          if (lore !== 0) return lore;
          return a.createdAt - b.createdAt;
        })
        .slice(0, MAX_IMAGE_CHECKS);
      const [newHash, ...candHashes] = await Promise.all([
        safeHash(newTok.imageUrl),
        ...top.map((c) => safeHash(c.imageUrl)),
      ]);
      top.forEach((c, i) => {
        c.image = imageMatch(newHash, candHashes[i]);
      });
    }

    const { original, others } = pickOriginal(scored);
    const minAgeMs = (settings.minOriginalAgeDays ?? 7) * 86400000;
    const homonyms = scored.filter(
      (s) => !s.confirmed && (s.complete === true || newTok.createdAt - s.createdAt >= minAgeMs),
    ).length;
    return { status: original ? 'found' : 'not_found', original, others, homonyms };
  }

  async function findOriginal(row, settings) {
    const start = now();
    let result;
    try {
      result = await withSlot(() => run(row, settings));
    } catch (err) {
      if (err && err.message === 'source_down') {
        result = { status: 'source_down', original: null, others: [], homonyms: 0 };
      } else {
        throw err;
      }
    }
    return { ...result, ms: now() - start };
  }

  return { findOriginal };
}
