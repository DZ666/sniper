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

  // копия src/lib/axiom-feed.js: parseMcText
  function parseMcText(text) {
    if (typeof text !== 'string') return null;
    const s = text.replace(/\s+/g, '').replace(/^MC/i, '').replace(/,/g, '');
    const m = /^\$?(\d+(?:\.\d+)?)([KMB])?$/i.exec(s);
    if (!m) return null;
    return Math.round(Number(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1));
  }

  // копия src/lib/axiom-feed.js: parseFeesText
  function parseFeesText(text) {
    if (typeof text !== 'string') return null;
    const s = text.replace(/\s+/g, '').replace(/,/g, '');
    if (!s.startsWith('F')) return null;
    const m = /^(\d+(?:\.\d+)?)([KM])?$/i.exec(s.slice(1));
    if (!m) return null;
    return Number(m[1]) * ({ K: 1e3, M: 1e6 }[(m[2] || '').toUpperCase()] || 1);
  }

  const MAX_DEPTH = 20;
  const MAX_OG_MARKS = 500;
  const ogMarks = new Set();
  let feesMarks = new Set();
  let lastRowHosts = new Map();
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

  function isFeesProps(p) {
    return p && typeof p === 'object' && p.source && typeof p.source === 'object' && typeof p.source.pairAddress === 'string';
  }

  function firstHost(fiber) {
    let host = fiber.child;
    while (host && typeof host.type !== 'string') host = host.child;
    return host && host.stateNode && host.stateNode.setAttribute ? host.stateNode : null;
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
    const rowHosts = new Map(); // DOM node -> mint

    for (const el of column.querySelectorAll('*')) {
      let fiber = fiberOf(el);
      const metrics = [];
      let tokenProps = null;
      for (let depth = 0; fiber && depth < MAX_DEPTH; depth++, fiber = fiber.return) {
        const props = fiber.memoizedProps;
        if (props && typeof props === 'object') {
          if (typeof props.rowTokenAddress === 'string') {
            rowMints.add(props.rowTokenAddress);
            const host = firstHost(fiber);
            if (host && !rowHosts.has(host)) rowHosts.set(host, props.rowTokenAddress);
            break;
          }
          if (!tokenProps) {
            if (isMetricProps(props)) {
              const value = typeof props.value === 'number' ? props.value : parseMcText(hostText(fiber));
              // An unreadable metric must not hide a readable one of the same row.
              if (typeof value === 'number') metrics.push({ metric: props.metric, value });
            } else if (isFeesProps(props)) {
              const fees = parseFeesText(hostText(fiber));
              if (typeof fees === 'number') metrics.push({ metric: 'fees', value: fees });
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
      if (row && row.feesSol !== null) rows.push(row);
    }

    let unparsed = 0;
    for (const mint of rowMints) {
      if (!parsed.get(mint) || parsed.get(mint).feesSol === null) unparsed++;
    }

    window.postMessage({ __aof: 1, kind: 'rows', rows, unparsed }, location.origin);
    lastRowHosts = rowHosts;
    applyMarks();
  }

  function ensureStyle() {
    if (document.getElementById('aof-style')) return;
    const style = document.createElement('style');
    style.id = 'aof-style';
    style.textContent = '[data-aof-fees]{outline:2px solid #4fc3f7;outline-offset:-2px}[data-aof-og]{outline:2px solid #f5c542;outline-offset:-2px}';
    (document.head || document.documentElement).appendChild(style);
  }

  function applyMarks() {
    ensureStyle();
    for (const [node, mint] of lastRowHosts) {
      if (ogMarks.has(mint)) node.setAttribute('data-aof-og', '1');
      else node.removeAttribute('data-aof-og');
      if (feesMarks.has(mint)) node.setAttribute('data-aof-fees', '1');
      else node.removeAttribute('data-aof-fees');
    }
    for (const el of document.querySelectorAll('[data-aof-og],[data-aof-fees]')) {
      if (lastRowHosts.has(el)) continue;
      el.removeAttribute('data-aof-og');
      el.removeAttribute('data-aof-fees');
    }
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window) return;
    const data = e.data;
    if (!data || data.__aof !== 1) return;
    if (data.kind === 'mark' && typeof data.mint === 'string') {
      ogMarks.delete(data.mint);
      ogMarks.add(data.mint);
      if (ogMarks.size > MAX_OG_MARKS) ogMarks.delete(ogMarks.values().next().value);
      applyMarks();
    } else if (data.kind === 'feesMarks' && Array.isArray(data.mints)) {
      feesMarks = new Set(data.mints.filter((m) => typeof m === 'string'));
      applyMarks();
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
