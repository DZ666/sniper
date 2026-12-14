// Pure mapping of Axiom New Pairs row props into a row (design D2).
export function rowFromProps(tokenProps, metricProps) {
  if (!tokenProps || typeof tokenProps.tokenAddress !== 'string' || typeof tokenProps.tokenName !== 'string') {
    return null;
  }
  let mcUsd = null;
  const metrics = Array.isArray(metricProps) ? metricProps : [];
  const mc = metrics.find((m) => m && m.metric === 'marketCap');
  if (mc && typeof mc.value === 'number' && Number.isFinite(mc.value)) mcUsd = Math.round(mc.value);
  let feesSol = null;
  const fees = metrics.find((m) => m && m.metric === 'fees');
  if (fees && typeof fees.value === 'number' && Number.isFinite(fees.value) && fees.value >= 0) feesSol = fees.value;
  return {
    mint: tokenProps.tokenAddress,
    pair: tokenProps.pairAddress,
    name: tokenProps.tokenName,
    ticker: tokenProps.tokenTicker,
    protocol: tokenProps.protocol,
    chain: tokenProps.chain,
    mcUsd,
    feesSol,
  };
}

// Solana-only rows: chain 'sol', or a base58 mint when chain is absent.
export function isSolanaRow(row) {
  if (!row || typeof row.mint !== 'string') return false;
  if (typeof row.chain === 'string') return row.chain === 'sol';
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(row.mint);
}

// Parses market cap text from the metric host node, e.g. "MC$12.6K" -> 12600 (design D2).
export function parseMcText(text) {
  if (typeof text !== 'string') return null;
  const s = text.replace(/\s+/g, '').replace(/^MC/i, '').replace(/,/g, '');
  const m = /^\$?(\d+(?:\.\d+)?)([KMB])?$/i.exec(s);
  if (!m) return null;
  return Math.round(Number(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1));
}

// Parses pair fees text from the row, e.g. "F6.96" -> 6.96 SOL (design D2).
export function parseFeesText(text) {
  if (typeof text !== 'string') return null;
  const s = text.replace(/\s+/g, '').replace(/,/g, '');
  if (!s.startsWith('F')) return null;
  const m = /^(\d+(?:\.\d+)?)([KM])?$/i.exec(s.slice(1));
  if (!m) return null;
  return Number(m[1]) * ({ K: 1e3, M: 1e6 }[(m[2] || '').toUpperCase()] || 1);
}
