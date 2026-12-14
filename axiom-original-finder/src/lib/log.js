// Trigger log (ring buffer of 100) and unparsed-row snapshot in chrome.storage.local (design D9).
// Entry: { at, token: { mint, name, ticker, mcUsd }, status,
//   original: { mint, name, symbol, createdAt, marketCapUsd, reasons, image, dexPaid, thumb } | null,
//   others: [{ mint, name, createdAt }] (up to 2), homonyms, dexPaid, ms }
// dexPaid: true | false | null — paid DexScreener profile of the new token (null = unknown)
// status: 'found' | 'not_found' | 'no_data' | 'source_down'

// All writes go through one promise chain so concurrent calls do not overwrite each other.
let queue = Promise.resolve();

function enqueue(fn) {
  queue = queue.then(fn, fn);
  return queue;
}

export function pushEntry(entries, entry, max = 100) {
  const list = Array.isArray(entries) ? entries : [];
  return [entry, ...list].slice(0, max);
}

export async function readAll() {
  const { log } = await chrome.storage.local.get({ log: [] });
  return Array.isArray(log) ? log : [];
}

export function append(entry) {
  return enqueue(async () => {
    const entries = await readAll();
    await chrome.storage.local.set({ log: pushEntry(entries, entry) });
  });
}

export function clear() {
  return enqueue(() => chrome.storage.local.remove(['log', 'unparsedRows']));
}

export async function readUnparsed() {
  const { unparsedRows } = await chrome.storage.local.get({ unparsedRows: null });
  if (unparsedRows && typeof unparsedRows === 'object' && typeof unparsedRows.n === 'number') {
    return { n: unparsedRows.n, at: typeof unparsedRows.at === 'number' ? unparsedRows.at : null };
  }
  return { n: 0, at: null };
}

export function setUnparsed(n) {
  return enqueue(() => chrome.storage.local.set({ unparsedRows: { n: Number(n) || 0, at: Date.now() } }));
}
