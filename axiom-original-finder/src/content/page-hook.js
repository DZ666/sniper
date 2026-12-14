// MAIN world script: reads New Pairs rows from React props and marks rows (design D2).
// No network requests and no clicks.
(() => {
  // копия src/lib/axiom-feed.js: rowFromProps
  function rowFromProps(tokenProps, metricProps) {
    if (!tokenProps || typeof tokenProps.tokenAddress !== 'string' || typeof tokenProps.tokenName !== 'string') {
      return null;
    }
    let mcUsd = null;
    const metrics = Array.isArray(metricProps) ? metricProps : [];
    const mc = metrics.find((m) => m && m.metric === 'marketCap');
    if (mc && typeof mc.value === 'number' && Number.isFinite(mc.value)) mcUsd = Math.round(mc.value);
    return {
      mint: tokenProps.tokenAddress,
      pair: tokenProps.pairAddress,
      name: tokenProps.tokenName,
      ticker: tokenProps.tokenTicker,
      protocol: tokenProps.protocol,
      chain: tokenProps.chain,
      mcUsd,
    };
  }

  // копия src/lib/axiom-feed.js: parseMcText
  function parseMcText(text) {
    if (typeof text !== 'string') return null;
    const s = text.replace(/\s+/g, '').replace(/^MC/i, '').replace(/,/g, '');
    const m = /^\$?(\d+(?:\.\d+)?)([KMB])?$/i.exec(s);
    if (!m) return null;
    return Math.round(Number(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1));
  }

  const MAX_DEPTH = 20;
  const INTERVAL_MS = 1000;

  function fiberOf(el) {
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    return key ? el[key] : null;
  }

  function isTokenProps(p) {
    return p && typeof p === 'object' && 'tokenAddress' in p && 'tokenTicker' in p && 'pairAddress' in p;
  }

  function isMetricProps(p) {
    return p && typeof p === 'object' && typeof p.metric === 'string';
  }

  function hostText(fiber) {
    let host = fiber.child;
    while (host && typeof host.type !== 'string') host = host.child;
    return host && host.stateNode ? host.stateNode.textContent : null;
  }

  function findColumn() {
    const spans = document.querySelectorAll('span');
    for (const span of spans) {
      if (span.textContent.trim() !== 'New Pairs') continue;
      for (let el = span.parentElement; el; el = el.parentElement) {
        if (el.querySelectorAll('img').length >= 5) return el;
      }
    }
    return null;
  }

  function scan() {
    const column = findColumn();
    if (!column) return;

    const byMint = new Map(); // mint -> { tokenProps, metrics }
    const rowMints = new Set();

    for (const el of column.querySelectorAll('*')) {
      let fiber = fiberOf(el);
      const metrics = [];
      let tokenProps = null;
      for (let depth = 0; fiber && depth < MAX_DEPTH; depth++, fiber = fiber.return) {
        const props = fiber.memoizedProps;
        if (props && typeof props === 'object') {
          if (typeof props.rowTokenAddress === 'string') {
            rowMints.add(props.rowTokenAddress);
            break;
          }
          if (!tokenProps) {
            if (isMetricProps(props)) {
              const value = typeof props.value === 'number' ? props.value : parseMcText(hostText(fiber));
              // An unreadable metric must not hide a readable one of the same row.
              if (typeof value === 'number') metrics.push({ metric: props.metric, value });
            }
            if (isTokenProps(props)) tokenProps = props;
          }
        }
      }
      if (!tokenProps) continue;
      const mint = typeof tokenProps.tokenAddress === 'string' ? tokenProps.tokenAddress : null;
      if (!mint) continue;
      let entry = byMint.get(mint);
      if (!entry) {
        entry = { tokenProps, metrics: [] };
        byMint.set(mint, entry);
      }
      entry.metrics.push(...metrics);
    }

    const rows = [];
    const parsed = new Map();
    for (const [mint, entry] of byMint) {
      const row = rowFromProps(entry.tokenProps, entry.metrics);
      parsed.set(mint, row);
      if (row && row.mcUsd !== null) rows.push(row);
    }

    let unparsed = 0;
    for (const mint of rowMints) {
      if (!parsed.get(mint) || parsed.get(mint).mcUsd === null) unparsed++;
    }

    window.postMessage({ __aof: 1, kind: 'rows', rows, unparsed }, location.origin);
  }

  function ensureStyle() {
    if (document.getElementById('aof-style')) return;
    const style = document.createElement('style');
    style.id = 'aof-style';
    style.textContent = '[data-aof-og]{outline:2px solid #f5c542;outline-offset:-2px}';
    (document.head || document.documentElement).appendChild(style);
  }

  function mark(mint) {
    const column = findColumn();
    const root = column || document.body;
    if (!root) return;
    for (const el of root.querySelectorAll('*')) {
      let fiber = fiberOf(el);
      for (let depth = 0; fiber && depth < MAX_DEPTH; depth++, fiber = fiber.return) {
        const props = fiber.memoizedProps;
        if (props && typeof props === 'object' && props.rowTokenAddress === mint) {
          let host = fiber.child;
          while (host && typeof host.type !== 'string') host = host.child;
          if (host && host.stateNode && host.stateNode.setAttribute) {
            ensureStyle();
            host.stateNode.setAttribute('data-aof-og', '1');
            return;
          }
        }
      }
    }
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window) return;
    const data = e.data;
    if (data && data.__aof === 1 && data.kind === 'mark' && typeof data.mint === 'string') {
      mark(data.mint);
    }
  });

  setInterval(() => {
    try {
      scan();
    } catch (err) {
      console.error('[aof] scan failed', err);
    }
  }, INTERVAL_MS);
})();
