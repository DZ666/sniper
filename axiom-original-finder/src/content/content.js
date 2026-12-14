// Isolated-world content script: threshold tracker, messaging, cards (design D7, D8).
(async () => {
  const [{ createThresholdTracker }, settingsMod, overlay, log, { isSolanaRow }, { cardEntries }] = await Promise.all([
    import(chrome.runtime.getURL('src/lib/threshold.js')),
    import(chrome.runtime.getURL('src/lib/settings.js')),
    import(chrome.runtime.getURL('src/content/overlay.js')),
    import(chrome.runtime.getURL('src/lib/log.js')),
    import(chrome.runtime.getURL('src/lib/axiom-feed.js')),
    import(chrome.runtime.getURL('src/lib/log-format.js')),
  ]);

  const UNPARSED_INTERVAL_MS = 10000;
  const tracker = createThresholdTracker();
  let settings = await settingsMod.load();
  let lastRows = [];
  let lastUnparsedAt = 0;

  async function refreshLog() {
    try {
      const [entries, unparsed, { logPanelCollapsed: collapsed, logPanelPos: pos }] = await Promise.all([
        log.readAll(),
        log.readUnparsed(),
        chrome.storage.local.get({ logPanelCollapsed: false, logPanelPos: null }),
      ]);
      overlay.renderLog(entries, unparsed, {
        visible: settings.logOnPage,
        showAll: settings.logShowAll,
        buyAmounts: settings.buyAmountsSol,
        sellPercents: settings.sellPercents,
        onTrade,
        collapsed,
        pos,
        onToggle: () => {
          try {
            chrome.storage.local.set({ logPanelCollapsed: !collapsed }).catch(() => {});
          } catch {
            // extension context may be invalidated after reload
          }
        },
        onClear: () => {
          try {
            log.clear().catch(() => {});
          } catch {
            // extension context may be invalidated after reload
          }
        },
        // logPanelPos changes do not trigger refreshLog: the panel is already in place.
        onMove: (newPos) => {
          try {
            chrome.storage.local.set({ logPanelPos: newPos }).catch(() => {});
          } catch {
            // extension context may be invalidated after reload
          }
        },
      });
    } catch {
      // extension context may be invalidated after reload
    }
  }

  // Cards come from the log, so every Axiom tab shows them, also after a reload (D8).
  async function refreshCards(rebuild) {
    try {
      const [entries, { dismissedCards }] = await Promise.all([
        log.readAll(),
        chrome.storage.local.get({ dismissedCards: [] }),
      ]);
      overlay.syncCards(cardEntries(entries, Date.now(), dismissedCards), { settings, onTrade, onDismiss, rebuild });
    } catch {
      // extension context may be invalidated after reload
    }
  }

  // Dismissals run one at a time so two closes in a row do not lose a key.
  let dismissQueue = Promise.resolve();

  function onDismiss(key) {
    const fn = async () => {
      try {
        const { dismissedCards } = await chrome.storage.local.get({ dismissedCards: [] });
        const list = Array.isArray(dismissedCards) ? dismissedCards : [];
        await chrome.storage.local.set({ dismissedCards: [...list, key].slice(-100) });
      } catch {
        // extension context may be invalidated after reload
      }
    };
    dismissQueue = dismissQueue.then(fn, fn);
    return dismissQueue;
  }

  refreshLog();
  refreshCards(false);
  setInterval(() => refreshCards(false), 60000);

  try {
    chrome.runtime.sendMessage({ type: 'trade-poll' }).then(async (r) => {
      if (r && r.expired === true) {
        overlay.showNotice('Сделка отменена: поручение устарело', false);
        return;
      }
      const order = r && r.order;
      if (!order || typeof order !== 'object' || !order.mint) return;
      const { executeTrade } = await import(chrome.runtime.getURL('src/content/trade.js'));
      await executeTrade(order, overlay.showNotice);
    }).catch(() => {});
  } catch {
    // extension context may be invalidated after reload
  }

  function send(msg) {
    try {
      chrome.runtime.sendMessage(msg).catch(() => {});
    } catch {
      // extension context may be invalidated after reload
    }
  }

  function onTrade(o) {
    try {
      chrome.runtime
        .sendMessage({ type: 'trade', ...o })
        .then((r) => {
          if (r && r.ok === false) overlay.showNotice('Сделка отменена: ' + r.reason, false);
        })
        .catch(() => {});
    } catch {
      // extension context may be invalidated after reload
    }
  }

  function trigger(row) {
    send({ type: 'trigger', token: row });
  }

  function postFeesMarks() {
    const mints = settings.enabled
      ? lastRows.filter((r) => typeof r.feesSol === 'number' && r.feesSol >= settings.feesThresholdSol).map((r) => r.mint)
      : [];
    window.postMessage({ __aof: 1, kind: 'feesMarks', mints }, location.origin);
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window) return;
    const data = e.data;
    if (!data || data.__aof !== 1 || data.kind !== 'rows') return;
    lastRows = Array.isArray(data.rows) ? data.rows.filter((row) => isSolanaRow(row)) : [];
    for (const row of lastRows) {
      if (tracker.update(row.mint, row.feesSol, settings.feesThresholdSol) && settings.enabled) trigger(row);
    }
    postFeesMarks();
    // Sent every 10 s even when 0, so the log shows the current snapshot.
    if (Date.now() - lastUnparsedAt >= UNPARSED_INTERVAL_MS) {
      lastUnparsedAt = Date.now();
      send({ type: 'unparsed', n: Number(data.unparsed) || 0 });
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'result' || !msg.result || !msg.token) return false;
    if (msg.result.status === 'found') {
      overlay.playSound(settings);
      window.postMessage({ __aof: 1, kind: 'mark', mint: msg.token.mint }, location.origin);
    } else if (msg.result.dexPaid === true) {
      overlay.playSound(settings);
    }
    return false;
  });

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area === 'local') {
      if ('log' in changes || 'dismissedCards' in changes) refreshCards(false);
      if ('log' in changes || 'logPanelCollapsed' in changes) {
        refreshLog();
      } else if ('unparsedRows' in changes) {
        // Only the counter changes; rebuilding the panel would break a drag and the table scroll.
        try {
          const v = changes.unparsedRows.newValue;
          const unparsed =
            v && typeof v === 'object' && typeof v.n === 'number'
              ? { n: v.n, at: typeof v.at === 'number' ? v.at : null }
              : { n: 0, at: null };
          overlay.updateUnparsed(unparsed);
        } catch {
          // extension context may be invalidated after reload
        }
      }
      return;
    }
    if (area !== 'sync') return;
    const prevThreshold = settings.feesThresholdSol;
    settings = await settingsMod.load();
    postFeesMarks();
    refreshLog();
    refreshCards(true);
    if (settings.feesThresholdSol !== prevThreshold) {
      const mints = tracker.recheck(settings.feesThresholdSol);
      if (!settings.enabled) return;
      for (const mint of mints) {
        const row = lastRows.find((r) => r.mint === mint);
        if (row) trigger(row);
      }
    }
  });
})();
