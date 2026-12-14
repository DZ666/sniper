// pump.fun search source (design D4).
const BASE_URL = 'https://frontend-api-v3.pump.fun/coins/search-unrestricted';
const TIMEOUT_MS = 5000;
const RETRY_DELAY_MS = 2000;
const PAGE = 50;

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function toTokenInfo(raw) {
  return {
    mint: raw.mint,
    name: raw.name,
    symbol: raw.symbol,
    description: raw.description ?? '',
    imageUrl: raw.image_uri,
    twitter: raw.twitter ?? '',
    website: raw.website ?? '',
    createdAt: raw.created_timestamp,
    marketCapUsd: raw.usd_market_cap ?? null,
    complete: raw.complete === true,
  };
}

function buildUrl(params) {
  const query = Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${BASE_URL}?${query}`;
}

export function createPumpfun({ fetchImpl = fetch, limiter, sleep = defaultSleep } = {}) {
  async function fetchOnce(url) {
    if (limiter) await limiter.acquire();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetchImpl(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      // A 200 with a non-array body is a failed request, not an empty result.
      if (!Array.isArray(data)) throw new Error('bad body');
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async function request(params) {
    const url = buildUrl(params);
    try {
      return await fetchOnce(url);
    } catch {
      await sleep(RETRY_DELAY_MS);
      try {
        return await fetchOnce(url);
      } catch {
        throw new Error('source_down');
      }
    }
  }

  async function getToken(mint) {
    const items = await request({ searchTerm: mint, limit: 5, offset: 0 });
    const raw = items.find((it) => it && it.mint === mint);
    return raw ? toTokenInfo(raw) : null;
  }

  async function searchByName(name) {
    const base = { searchTerm: name, sort: 'created_timestamp' };
    const pages = [];
    const first = await request({ ...base, order: 'DESC', limit: PAGE, offset: 0 });
    pages.push(first);
    if (first.length >= PAGE) {
      pages.push(await request({ ...base, order: 'DESC', limit: PAGE, offset: PAGE }));
    }
    pages.push(await request({ ...base, order: 'ASC', limit: PAGE, offset: 0 }));

    const byMint = new Map();
    for (const page of pages) {
      for (const raw of page) {
        if (raw && typeof raw.mint === 'string' && !byMint.has(raw.mint)) byMint.set(raw.mint, toTokenInfo(raw));
      }
    }
    return [...byMint.values()];
  }

  return { getToken, searchByName };
}
