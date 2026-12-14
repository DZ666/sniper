// Service worker: wires the pump.fun source, finder, settings and log (design D4, D7, D9).
import { createRateLimiter } from '../lib/rate-limit.js';
import * as settings from '../lib/settings.js';
import * as log from '../lib/log.js';
import { createPumpfun } from './sources/pumpfun.js';
import { createDexscreener } from './sources/dexscreener.js';
import { createFinder } from './finder.js';
import { dhash, thumbnail } from './image-hash.js';
import { validateTrade } from '../lib/trade.js';

const source = createPumpfun({ limiter: createRateLimiter({ max: 20, windowMs: 60000 }) });
const dex = createDexscreener({ limiter: createRateLimiter({ max: 50, windowMs: 60000 }) });
const finder = createFinder({ source, hashImage: dhash, dex });

// Mints already handled by any tab, shared across tabs and reloads via chrome.storage.session (D7).
const FIRED_MAX = 2000;
let fired = null; // Map<mint, at>
let firedLoad = null;

function loadFired() {
  if (!firedLoad) {
    firedLoad = chrome.storage.session.get({ firedMints: {} }).then(({ firedMints }) => {
      fired = new Map(Object.entries(firedMints && typeof firedMints === 'object' ? firedMints : {}));
    }).catch(() => {
      // Degrade to in-memory dedupe instead of failing every later trigger.
      fired = new Map();
    });
  }
  return firedLoad;
}

// Returns true only for the first trigger of a mint; check and mark run without an await between them.
async function claim(mint) {
  await loadFired();
  if (fired.has(mint)) return false;
  fired.set(mint, Date.now());
  if (fired.size > FIRED_MAX) fired.delete(fired.keys().next().value);
  chrome.storage.session.set({ firedMints: Object.fromEntries(fired) }).catch(() => {});
  return true;
}

// While triggers are unfinished, ping an extension API every 20 s so Chrome does not stop the worker (D7).
let pending = 0;
let keepAlive = null;

async function handleTrigger(token, tabId) {
  if (!(await claim(token.mint))) return;
  pending++;
  if (pending === 1) keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  try {
    await runTrigger(token, tabId);
  } finally {
    pending--;
    if (pending === 0) {
      clearInterval(keepAlive);
      keepAlive = null;
    }
  }
}

async function runTrigger(token, tabId) {
  const current = await settings.load();
  const [result, dexPaid] = await Promise.all([
    finder.findOriginal(token, current),
    dex.isProfilePaid(token.mint).catch(() => null),
  ]);
  // The card image comes only as a data: URL made here, never fetched by the tab (D6).
  if (result.original) {
    result.original.thumb = await thumbnail(result.original.imageUrl).catch(() => null);
  }
  await log.append({
    at: Date.now(),
    token: { mint: token.mint, name: token.name, ticker: token.ticker, mcUsd: token.mcUsd },
    status: result.status,
    original: result.original
      ? {
          mint: result.original.mint,
          name: result.original.name,
          symbol: result.original.symbol,
          createdAt: result.original.createdAt,
          marketCapUsd: result.original.marketCapUsd,
          reasons: result.original.reasons,
          image: result.original.image,
          dexPaid: result.original.dexPaid,
          thumb: result.original.thumb,
        }
      : null,
    others: (result.others || []).slice(0, 2).map((o) => ({ mint: o.mint, name: o.name, createdAt: o.createdAt })),
    homonyms: result.homonyms,
    dexPaid,
    ms: result.ms,
  });
  if (typeof tabId === 'number') {
    await chrome.tabs.sendMessage(tabId, { type: 'result', token, result: { ...result, dexPaid } });
  }
}

// Trade orders waiting for the tab opened for them; given out once, only within TRADE_TTL_MS (D11).
const TRADE_TTL_MS = 60000;
const TRADE_DROP_MS = 10 * 60000;
const tradeKey = (id) => 'trade:' + id;
const pendingTrades = new Map(); // tabId -> { order, at }
let pollQueue = Promise.resolve();

async function startTrade(msg) {
  const v = validateTrade(msg, await settings.load());
  if (!v.ok) return { ok: false, reason: v.reason };
  const tab = await chrome.tabs.create({
    url: 'https://axiom.trade/token/' + encodeURIComponent(v.order.mint),
    active: true,
  });
  const rec = { order: v.order, at: Date.now() };
  pendingTrades.set(tab.id, rec);
  await chrome.storage.session.set({ [tradeKey(tab.id)]: rec }).catch(() => {});
  dropOldTrades().catch(() => {});
  return { ok: true };
}

async function dropOldTrades() {
  for (const [id, p] of pendingTrades) {
    if (Date.now() - p.at > TRADE_DROP_MS) pendingTrades.delete(id);
  }
  const all = await chrome.storage.session.get(null);
  const keys = Object.entries(all)
    .filter(([k, v]) => k.startsWith('trade:') && (!(v && typeof v.at === 'number') || Date.now() - v.at > TRADE_DROP_MS))
    .map(([k]) => k);
  if (keys.length > 0) await chrome.storage.session.remove(keys);
}

async function takeTrade(id) {
  const key = tradeKey(id);
  let rec = pendingTrades.get(id);
  pendingTrades.delete(id);
  if (!rec) {
    const got = await chrome.storage.session.get(key).catch(() => ({}));
    rec = got[key];
  }
  await chrome.storage.session.remove(key).catch(() => {});
  if (!rec || !rec.order) return null;
  if (Date.now() - rec.at >= TRADE_TTL_MS) return { expired: true };
  return { order: rec.order };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (!msg || typeof msg !== 'object') return false;
  if (msg.type === 'trade') {
    startTrade(msg).then(sendResponse, (err) => {
      console.error('[aof] trade failed', err);
      sendResponse({ ok: false, reason: 'ошибка: ' + err.message });
    });
    return true;
  }
  if (msg.type === 'trade-poll') {
    const id = sender.tab?.id;
    if (typeof id !== 'number') {
      sendResponse(null);
      return false;
    }
    const run = pollQueue.then(() => takeTrade(id));
    pollQueue = run.catch(() => {});
    run.then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (msg.type === 'trigger' && msg.token) {
    handleTrigger(msg.token, sender.tab?.id).catch((err) => console.error('[aof] trigger failed', err));
  } else if (msg.type === 'unparsed') {
    log.setUnparsed(msg.n).catch((err) => console.error('[aof] unparsed failed', err));
  }
  return false;
});
