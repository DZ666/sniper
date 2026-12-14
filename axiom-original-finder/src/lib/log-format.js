// Text of log cells and statuses, shared by popup and on-page panel (design D9). Pure: no DOM, no chrome.*.

export const STATUS_LABELS = {
  found: 'оригинал найден',
  not_found: 'оригинал не найден',
  no_data: 'нет данных о токене',
  source_down: 'источник недоступен',
};

export function statusText(entry) {
  const label = STATUS_LABELS[entry.status] ?? String(entry.status ?? '');
  let text = entry.status === 'not_found' ? `${label}, однофамильцев: ${entry.homonyms ?? 0}` : label;
  if (entry.dexPaid === true) text += ', Dex оплачен';
  return text;
}

// Without showAll only entries with a found original or a paid DexScreener profile are shown.
export function visibleEntries(entries, showAll) {
  return showAll ? entries : entries.filter((e) => e && (e.status === 'found' || e.dexPaid === true));
}

export function formatTime(ms) {
  return new Date(ms).toLocaleTimeString('ru-RU');
}

export function unparsedText(u) {
  return u.at === null ? 'нет данных' : `${u.n} (снимок в ${formatTime(u.at)})`;
}

// Cells in column order: time, token, market cap, status, original, ms.
export function entryCells(entry) {
  const token = entry.token || {};
  const original = entry.original;
  const tokenText = `${token.name ?? ''} ($${token.ticker ?? ''})`;
  return [
    { text: formatTime(entry.at) },
    typeof token.mint === 'string' && token.mint !== ''
      ? { text: tokenText, href: 'https://axiom.trade/token/' + encodeURIComponent(token.mint), copy: token.mint }
      : { text: tokenText },
    { text: typeof token.mcUsd === 'number' ? `$${token.mcUsd}` : '' },
    { text: statusText(entry) },
    original && original.mint
      ? {
          text: original.name || original.mint,
          href: `https://axiom.trade/token/${encodeURIComponent(original.mint)}`,
          copy: original.mint,
        }
      : { text: '' },
    { text: typeof entry.ms === 'number' ? String(entry.ms) : '' },
  ];
}

// Cards from the log (design D8): shown for an hour after the trigger, until closed.
export const CARD_MAX_AGE_MS = 3600000;

export function cardKey(entry) {
  return `${entry.at}:${entry.token && entry.token.mint}`;
}

export function needsCard(entry) {
  return (
    !!entry &&
    ((entry.status === 'found' && !!(entry.original && entry.original.mint)) ||
      (entry.status !== 'found' && entry.dexPaid === true && !!(entry.token && entry.token.mint)))
  );
}

// Entries (newest first, as in the log) that get a card: not older than CARD_MAX_AGE_MS, not dismissed; at most 5.
export function cardEntries(entries, now, dismissed) {
  const closed = Array.isArray(dismissed) ? dismissed : [];
  return entries
    .filter((e) => needsCard(e) && now - e.at <= CARD_MAX_AGE_MS && !closed.includes(cardKey(e)))
    .slice(0, 5);
}
