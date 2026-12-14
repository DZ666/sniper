// Trade order helpers: parsing settings lists, checking orders, picking the target (design D11).
// Pure module: no DOM and no chrome.* here.

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// '0.1, 0.3' -> [0.1, 0.3]; '' -> []; any bad piece -> null. Decimal separator is a dot.
export function parseList(text) {
  const s = String(text ?? '').trim();
  if (s === '') return [];
  const parts = s.split(/[\s,;]+/);
  const out = [];
  for (const p of parts) {
    if (!/^\d+(\.\d+)?$/.test(p)) return null;
    out.push(Number(p));
  }
  return out;
}

function normTicker(t) {
  return t.trim().replace(/^\$/, '').toLowerCase();
}

// Compares tickers ignoring edge spaces, one leading '$' and case; empty never matches.
export function sameTicker(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = normTicker(a);
  const y = normTicker(b);
  return x !== '' && y !== '' && x === y;
}

export function validateTrade(msg, settings) {
  const m = msg && typeof msg === 'object' ? msg : {};
  const s = settings && typeof settings === 'object' ? settings : {};
  const { side, mint, ticker, amount } = m;
  if (side !== 'buy' && side !== 'sell') return { ok: false, reason: 'неизвестная сторона сделки' };
  if (typeof mint !== 'string' || !MINT_RE.test(mint)) return { ok: false, reason: 'неверный адрес токена' };
  if (typeof ticker !== 'string' || !/^\S{1,20}$/.test(ticker.trim())) {
    return { ok: false, reason: 'неверный тикер' };
  }
  if (typeof amount !== 'number') return { ok: false, reason: 'сумма не число' };
  const allowed = side === 'buy' ? s.buyAmountsSol : s.sellPercents;
  if (!Array.isArray(allowed) || !allowed.includes(amount)) {
    return { ok: false, reason: 'сумма не из настроек' };
  }
  return { ok: true, order: { side, mint, ticker: ticker.trim(), amount } };
}

// Token to trade for a log entry or a result: for 'found' only the original (or null if it has no
// mint/symbol, never the new token); for any other status the new token with paid Dex.
export function tradeTarget(x) {
  const o = x?.original;
  if (x?.status === 'found') {
    if (typeof o?.mint === 'string' && typeof o.symbol === 'string' && o.symbol !== '') {
      return { mint: o.mint, ticker: o.symbol };
    }
    return null;
  }
  const t = x?.token;
  if (x?.dexPaid === true && typeof t?.mint === 'string' && typeof t.ticker === 'string' && t.ticker !== '') {
    return { mint: t.mint, ticker: t.ticker };
  }
  return null;
}

export function amountText(side, amount) {
  return side === 'buy' ? `${amount} SOL` : `${amount}%`;
}
