// Popup: trigger log table, unparsed-row counter, clear button, settings link (design D9).
import { readAll, readUnparsed, clear } from '../lib/log.js';
import { entryCells, unparsedText, visibleEntries } from '../lib/log-format.js';
import * as settings from '../lib/settings.js';
import { tradeTarget, amountText } from '../lib/trade.js';

function cell({ text, href, copy }) {
  const td = document.createElement('td');
  if (href) {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = text;
    td.append(a);
  } else {
    td.textContent = text ?? '';
  }
  if (copy) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy';
    btn.title = 'Копировать адрес';
    btn.textContent = '⧉';
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copy);
        btn.textContent = '✓';
        setTimeout(() => {
          btn.textContent = '⧉';
        }, 1500);
      } catch {
        // clipboard may be unavailable
      }
    });
    td.append(btn);
  }
  return td;
}

// Buy/sell buttons for one log entry, as on the page panel (D11); a click only sends the order.
function tradeCell(entry, buyAmounts, sellPercents) {
  const td = document.createElement('td');
  const target = tradeTarget(entry);
  if (!target) return td;
  const buttons = [];
  const buyRow = document.createElement('div');
  const sellRow = document.createElement('div');
  td.append(buyRow, sellRow);
  const add = (row, side, amount, label) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = side;
    btn.title = amountText(side, amount);
    btn.textContent = label;
    btn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      for (const b of buttons) b.disabled = true;
      setTimeout(() => {
        for (const b of buttons) b.disabled = false;
      }, 5000);
      chrome.runtime
        .sendMessage({ type: 'trade', side, mint: target.mint, ticker: target.ticker, amount })
        .then((r) => {
          document.getElementById('tradeStatus').textContent =
            r && r.ok === false ? 'Сделка отменена: ' + r.reason : '';
        })
        .catch(() => {});
    });
    buttons.push(btn);
    row.append(btn);
  };
  const buys = Array.isArray(buyAmounts) ? buyAmounts : [];
  for (const a of buys) add(buyRow, 'buy', a, String(a));
  for (const p of Array.isArray(sellPercents) ? sellPercents : []) add(sellRow, 'sell', p, `${p}%`);
  return td;
}

async function render() {
  const [entries, unparsed, s] = await Promise.all([readAll(), readUnparsed(), settings.load()]);
  document.getElementById('unparsed').textContent = unparsedText(unparsed);
  const visible = visibleEntries(entries, s.logShowAll);
  const tbody = document.getElementById('rows');
  tbody.replaceChildren();
  for (const e of visible) {
    const tr = document.createElement('tr');
    tr.append(...entryCells(e).map(cell));
    tr.append(tradeCell(e, s.buyAmountsSol, s.sellPercents));
    tbody.append(tr);
  }
  document.getElementById('empty').hidden = visible.length > 0;
  const noBuys = !Array.isArray(s.buyAmountsSol) || s.buyAmountsSol.length === 0;
  document.getElementById('buyHint').hidden = !(noBuys && visible.some((e) => tradeTarget(e) !== null));
}

document.getElementById('clear').addEventListener('click', async () => {
  await clear();
  await render();
});

document.getElementById('options').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

const logOnPage = document.getElementById('logOnPage');
const logShowAll = document.getElementById('logShowAll');
settings.load().then((s) => {
  logOnPage.checked = s.logOnPage;
  logShowAll.checked = s.logShowAll;
});
logOnPage.addEventListener('change', () => {
  settings.save({ logOnPage: logOnPage.checked });
});
logShowAll.addEventListener('change', async () => {
  await settings.save({ logShowAll: logShowAll.checked });
  await render();
});

render();
