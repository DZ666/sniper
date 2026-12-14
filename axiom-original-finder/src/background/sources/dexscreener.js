// DexScreener paid-profile check, an auxiliary ranking source (design D4).
const BASE_URL = 'https://api.dexscreener.com/orders/v1/solana/';
const TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 2 * 60 * 1000;
const CACHE_MAX = 500;

// body: { orders: [...], boosts: [...] } or the older plain array of orders.
// Returns true if a token profile order is approved, false if not, null if the body is not understood.
export function parsePaid(body) {
  const orders = Array.isArray(body) ? body : body && Array.isArray(body.orders) ? body.orders : null;
  if (orders === null) return null;
  return orders.some((o) => o && o.type === 'tokenProfile' && o.status === 'approved');
}

export function createDexscreener({ fetchImpl = fetch, limiter, now = Date.now } = {}) {
  const cache = new Map(); // mint -> { at, promise } (promise never rejects; null means unknown)

  async function request(mint) {
    try {
      if (limiter) await limiter.acquire();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const res = await fetchImpl(`${BASE_URL}${encodeURIComponent(mint)}`, {
          signal: controller.signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        });
        if (!res.ok) return null;
        return parsePaid(await res.json());
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return null;
    }
  }

  function isProfilePaid(mint) {
    const hit = cache.get(mint);
    if (hit && now() - hit.at < CACHE_TTL_MS) return hit.promise;
    if (hit) cache.delete(mint);
    // The promise is cached at start so concurrent calls for one mint share one request.
    const entry = { at: now(), promise: request(mint) };
    cache.set(mint, entry);
    // Keep at most 500 mints; Map keeps insertion order, so drop the oldest.
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return entry.promise;
  }

  return { isProfilePaid };
}
