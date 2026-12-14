// Cards with the found original and the log panel, in a closed Shadow DOM (design D8, D9).
import { entryCells, unparsedText, visibleEntries, cardKey } from '../lib/log-format.js';
import { clampPos } from '../lib/panel-pos.js';
import { tradeTarget, amountText } from '../lib/trade.js';

const STYLE = `
:host { all: initial; }
.stack { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; display: flex; flex-direction: column; gap: 6px; width: 280px; max-height: calc(100vh - 32px); overflow-y: auto; font: 11px/1.4 system-ui, sans-serif; color: #eee; }
.card { position: relative; background: #16181d; border: 1px solid #f5c542; border-radius: 8px; padding: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.5); }
.head { display: flex; gap: 8px; align-items: center; }
.head img { width: 32px; height: 32px; border-radius: 6px; object-fit: cover; background: #222; }
.name { font-weight: 600; font-size: 12px; }
.meta { color: #aaa; }
.reasons { margin: 4px 0; color: #f5c542; }
.links { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0; }
a { color: #6cb4ff; text-decoration: none; }
a:hover { text-decoration: underline; }
button { font: inherit; cursor: pointer; background: #2a2d35; color: #eee; border: 1px solid #444; border-radius: 4px; padding: 2px 8px; }
.close { position: absolute; top: 4px; right: 4px; border: none; background: transparent; font-size: 16px; line-height: 1; padding: 2px 6px; }
.more { margin-top: 6px; border-top: 1px solid #333; padding-top: 6px; }
.more-item { display: flex; gap: 6px; }
.log { position: fixed; left: 16px; bottom: 16px; z-index: 2147483647; width: 680px; max-height: 50vh; display: flex; flex-direction: column; font: 11px/1.4 system-ui, sans-serif; color: #eee; background: #16181d; border: 1px solid #333; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.5); }
.log[hidden] { display: none; }
.log.collapsed { width: auto; background: transparent; border: none; box-shadow: none; }
.log-head { display: flex; gap: 12px; align-items: center; padding: 6px 10px; border-bottom: 1px solid #333; cursor: move; user-select: none; }
.log-pill { cursor: move; user-select: none; }
.log.dragging { user-select: none; }
.log-title { font-weight: 600; }
.log-body { overflow-y: auto; }
.log table { border-collapse: collapse; width: 100%; }
.log th, .log td { text-align: left; padding: 2px 4px; border-bottom: 1px solid #333; vertical-align: top; }
.log-empty { color: #aaa; padding: 8px 10px; }
.trade { display: flex; flex-direction: column; gap: 2px; margin: 4px 0; }
.trade-row { display: flex; flex-wrap: wrap; gap: 3px; }
.trade button { font-size: 10px; line-height: 1.2; padding: 0 4px; }
.trade .buy { border-color: #2e7d32; color: #7ee787; }
.trade .sell { border-color: #c62828; color: #ff7b72; }
button:disabled { opacity: .5; cursor: default; }
.notice.ok { border-color: #2e7d32; }
.notice.err { border-color: #c62828; }
.copy { font-size: 10px; padding: 0 3px; margin-left: 3px; line-height: 1.2; }
`;

const REASON_LABELS = {
  tweet: 'твит',
  community: 'сообщество X',
  profile: 'профиль X',
  website: 'сайт',
  ticker: 'тикер',
  bonded: 'сбонжен',
  'name-only': 'только имя',
};

const IMAGE_LABELS = {
  same: 'картинка: такая же',
  similar: 'картинка: похожая',
  unknown: 'картинка: не проверена',
};

let stack = null;
let logPanel = null;
const tradeLock = new Map(); // mint -> until
// Saved panel position { left, top } or null for the default bottom-left corner.
let logPos = null;
// Position of the last drag; wins over the incoming pos until storage catches up with it.
let droppedPos = null;
// While a drag is in progress renderLog only remembers its latest arguments.
let dragActive = false;
let pendingRender = null;
// Counter span of the expanded panel, or null.
let unparsedSpan = null;
const DRAG_THRESHOLD_PX = 4;

export function mount() {
  if (stack) return;
  const host = document.createElement('div');
  host.id = 'aof-root';
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  stack = document.createElement('div');
  stack.className = 'stack';
  logPanel = document.createElement('div');
  logPanel.className = 'log';
  logPanel.hidden = true;
  shadow.append(style, stack, logPanel);
  document.body.appendChild(host);
  // Keep the panel inside the window after a resize; nothing is written to storage.
  window.addEventListener('resize', () => applyLogPos());
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

function link(text, href) {
  return el('a', { href, target: '_blank', rel: 'noopener', text });
}

function age(createdAt) {
  const ms = Date.now() - createdAt;
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days >= 1) return `${days}d`;
  if (hours >= 1) return `${hours}h`;
  return `${minutes}m`;
}

function formatMc(mc) {
  return `$${(mc / 1000).toFixed(1)}K`;
}

function reasonLabel(reason) {
  if (reason.startsWith('description:')) {
    const value = Number(reason.slice('description:'.length));
    return `описание: ${Math.round(value * 100)}%`;
  }
  return REASON_LABELS[reason] ?? reason;
}

function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    osc.onended = () => ctx.close();
  } catch {
    // sound is optional
  }
}

// Builds a card for one token: image slot, name, meta line, reasons, links, copy and close buttons.
// thumb is used only if it is a data: PNG made by the service worker; otherwise the slot stays empty (D6).
// The close button removes the card and calls onClose() if it is given.
function buildCard({ mint: rawMint, name, meta, reasons, thumb, onClose }) {
  const mint = encodeURIComponent(rawMint);

  const img = el('img', { alt: '' });
  img.referrerPolicy = 'no-referrer';
  if (typeof thumb === 'string' && thumb.startsWith('data:image/png;base64,')) img.src = thumb;

  const copyBtn = el('button', { type: 'button', text: 'Копировать адрес' });
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(rawMint);
      copyBtn.textContent = 'Скопировано';
      setTimeout(() => {
        copyBtn.textContent = 'Копировать адрес';
      }, 1500);
    } catch {
      // clipboard may be unavailable
    }
  });

  const closeBtn = el('button', { type: 'button', class: 'close', title: 'Закрыть', text: '×' });

  const card = el('div', { class: 'card' }, [
    closeBtn,
    el('div', { class: 'head' }, [
      img,
      el('div', {}, [
        el('div', { class: 'name', text: name ?? '' }),
        el('div', { class: 'meta', text: meta }),
      ]),
    ]),
    el('div', { class: 'reasons', text: reasons }),
    el('div', { class: 'links' }, [
      link('Axiom', `https://axiom.trade/token/${mint}`),
      link('pump.fun', `https://pump.fun/coin/${mint}`),
      link('DexScreener', `https://dexscreener.com/solana/${mint}`),
      link('Solscan', `https://solscan.io/token/${mint}`),
    ]),
    copyBtn,
  ]);
  closeBtn.addEventListener('click', () => {
    card.remove();
    if (typeof onClose === 'function') onClose();
  });
  return card;
}

// Buy buttons (SOL amounts from settings) and sell buttons (percents) for one target, or null.
// A click only sends the order out; all buttons of the block are disabled for 5 s.
function tradeButtons(target, buyAmounts, sellPercents, onTrade) {
  if (!target || typeof onTrade !== 'function') return null;
  const box = el('div', { class: 'trade' });
  const buyRow = el('div', { class: 'trade-row' });
  const sellRow = el('div', { class: 'trade-row' });
  box.append(buyRow, sellRow);
  const add = (row, side, amount, label) => {
    const btn = el('button', { type: 'button', class: side, title: amountText(side, amount), text: label });
    btn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      if ((tradeLock.get(target.mint) || 0) > Date.now()) return;
      tradeLock.set(target.mint, Date.now() + 5000);
      const all = box.querySelectorAll('button');
      for (const b of all) b.disabled = true;
      setTimeout(() => {
        for (const b of all) b.disabled = false;
      }, 5000);
      onTrade({ side, mint: target.mint, ticker: target.ticker, amount });
    });
    row.append(btn);
  };
  const buys = Array.isArray(buyAmounts) ? buyAmounts : [];
  if (buys.length === 0) buyRow.append(el('span', { class: 'meta', text: 'суммы покупки — в настройках' }));
  for (const a of buys) add(buyRow, 'buy', a, String(a));
  for (const p of Array.isArray(sellPercents) ? sellPercents : []) add(sellRow, 'sell', p, `${p}%`);
  // A click on this token elsewhere (card or log row, or before a log rebuild) keeps blocking here.
  const left = (tradeLock.get(target.mint) || 0) - Date.now();
  if (left > 0) {
    const all = box.querySelectorAll('button');
    for (const b of all) b.disabled = true;
    setTimeout(() => {
      for (const b of all) b.disabled = false;
    }, left);
  }
  return box;
}

// Builds (does not insert) the card of the found original, or returns null.
function buildFoundCard(token, result, settings, onTrade, onClose) {
  const original = result && result.original;
  if (!original) return null;

  const metaParts = [original.symbol ? `$${original.symbol}` : ''];
  if (typeof original.createdAt === 'number') metaParts.push(age(original.createdAt));
  if (typeof original.marketCapUsd === 'number') metaParts.push(formatMc(original.marketCapUsd));

  const origReasons = original.reasons || [];
  const reasons = [...(origReasons.includes('name-only') ? [] : ['имя']), ...origReasons.map(reasonLabel)];
  if (IMAGE_LABELS[original.image]) reasons.push(IMAGE_LABELS[original.image]);
  if (original.dexPaid === true) reasons.unshift('Dex оплачен');

  const card = buildCard({
    mint: original.mint,
    name: original.name,
    meta: metaParts.filter(Boolean).join(' · '),
    reasons: reasons.join(', '),
    thumb: original.thumb,
    onClose,
  });

  const trade = tradeButtons(
    tradeTarget({ ...result, token }),
    settings.buyAmountsSol,
    settings.sellPercents,
    onTrade,
  );
  if (trade) card.querySelector('.head').after(trade);

  const others = Array.isArray(result.others) ? result.others : [];
  if (others.length) {
    const more = el('div', { class: 'more' }, [el('div', { class: 'meta', text: 'ещё совпадения' })]);
    for (const o of others) {
      more.append(
        el('div', { class: 'more-item' }, [
          el('span', { text: o.name ?? '' }),
          el('span', { class: 'meta', text: age(o.createdAt) }),
          link('Axiom', `https://axiom.trade/token/${encodeURIComponent(o.mint)}`),
        ]),
      );
    }
    card.append(more);
  }

  return card;
}

// Card of the new token itself (data of the Axiom row, no image) when no original was found
// but its DexScreener profile is paid (D8). Builds (does not insert) the card, or returns null.
function buildDexCard(token, settings, onTrade, onClose) {
  if (!token || !token.mint) return null;
  const metaParts = [token.ticker ? `$${token.ticker}` : ''];
  if (typeof token.mcUsd === 'number') metaParts.push(formatMc(token.mcUsd));
  const card = buildCard({
    mint: token.mint,
    name: token.name,
    meta: metaParts.filter(Boolean).join(' · '),
    reasons: 'Dex оплачен, оригинал не найден',
    thumb: null,
    onClose,
  });
  const trade = tradeButtons(
    tradeTarget({ status: 'not_found', original: null, dexPaid: true, token }),
    settings.buyAmountsSol,
    settings.sellPercents,
    onTrade,
  );
  if (trade) card.querySelector('.head').after(trade);
  return card;
}

// Shows the cards of the given log entries (already selected by cardEntries) in their order.
// Cards already on screen are kept by dataset.key; cards of entries no longer given are removed.
export function syncCards(entries, { settings, onTrade, onDismiss, rebuild }) {
  mount();
  if (rebuild === true) stack.replaceChildren();
  const existing = new Map();
  for (const node of stack.children) {
    if (node.dataset.key) existing.set(node.dataset.key, node);
  }
  const wanted = new Set(entries.map((entry) => cardKey(entry)));
  for (const [key, node] of existing) {
    if (!wanted.has(key)) node.remove();
  }
  // A card already in its place is not moved, so a click in progress on it is not lost.
  let i = 0;
  for (const entry of entries) {
    const key = cardKey(entry);
    let card = existing.get(key);
    if (!card) {
      const onClose = () => onDismiss(key);
      card =
        entry.status === 'found'
          ? buildFoundCard(
              entry.token,
              { status: entry.status, original: entry.original, others: entry.others || [], dexPaid: entry.dexPaid },
              settings,
              onTrade,
              onClose,
            )
          : buildDexCard(entry.token, settings, onTrade, onClose);
      if (!card) continue;
      card.dataset.key = key;
    }
    const at = [...stack.children].filter((c) => c.dataset.key)[i];
    if (at !== card) stack.insertBefore(card, at || null);
    i += 1;
  }
}

export function playSound(settings) {
  if (settings && settings.sound) beep();
}

// Button that copies `text` to the clipboard; shows ✓ for 1.5 s, errors are ignored.
function copyButton(text) {
  const btn = el('button', { type: 'button', class: 'copy', title: 'Копировать адрес', text: '⧉' });
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = '✓';
      setTimeout(() => {
        btn.textContent = '⧉';
      }, 1500);
    } catch {
      // clipboard may be unavailable
    }
  });
  return btn;
}

function setPanelPos(pos) {
  logPanel.style.left = `${pos.left}px`;
  logPanel.style.top = `${pos.top}px`;
  logPanel.style.right = 'auto';
  logPanel.style.bottom = 'auto';
}

function clampToWindow(pos) {
  const rect = logPanel.getBoundingClientRect();
  return clampPos(
    pos,
    { width: rect.width, height: rect.height },
    { width: window.innerWidth, height: window.innerHeight },
  );
}

// Places the panel at logPos (clamped to the window) or back to the default corner from the stylesheet.
function applyLogPos() {
  if (!logPanel || logPanel.hidden) return;
  const pos = logPos && clampToWindow(logPos);
  if (pos) {
    setPanelPos(pos);
  } else {
    logPanel.style.left = '';
    logPanel.style.top = '';
    logPanel.style.right = '';
    logPanel.style.bottom = '';
  }
}

// Drags the panel by `handle`. For the pill, a move under DRAG_THRESHOLD_PX counts as a click.
function makeDraggable(handle, { onMove, onClick }) {
  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const inner = e.target.closest('button, a');
    if (inner && inner !== handle) return;

    const start = logPanel.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = !onClick;
    let last = null;
    let finished = false;

    handle.setPointerCapture(e.pointerId);
    logPanel.classList.add('dragging');
    dragActive = true;

    const onPointerMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      moved = true;
      last = clampToWindow({ left: start.left + dx, top: start.top + dy });
      if (last) setPanelPos(last);
    };

    // Runs once for pointerup, pointercancel or lostpointercapture, whichever comes first.
    const finish = (ev) => {
      if (finished) return;
      finished = true;
      handle.removeEventListener('pointermove', onPointerMove);
      handle.removeEventListener('pointerup', finish);
      handle.removeEventListener('pointercancel', finish);
      handle.removeEventListener('lostpointercapture', finish);
      logPanel.classList.remove('dragging');
      dragActive = false;
      if (last) {
        logPos = last;
        droppedPos = last;
        if (onMove) onMove(last);
      } else if (!moved && onClick && ev.type === 'pointerup') {
        onClick();
      }
      if (pendingRender) {
        const args = pendingRender;
        pendingRender = null;
        renderLog(...args);
      }
    };

    handle.addEventListener('pointermove', onPointerMove);
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', finish);
    handle.addEventListener('lostpointercapture', finish);
  });
}

// Rebuilds the whole log panel on every call; all text goes through textContent.
// During a drag the call is deferred until the drag ends.
export function renderLog(entries, unparsed, opts) {
  if (dragActive) {
    pendingRender = [entries, unparsed, opts];
    return;
  }
  const { visible, collapsed, onToggle, onClear, pos, onMove, showAll, buyAmounts, sellPercents, onTrade } = opts;
  const shown = visibleEntries(entries, showAll);
  if (droppedPos && pos && pos.left === droppedPos.left && pos.top === droppedPos.top) droppedPos = null;
  logPos = droppedPos ?? pos ?? null;
  mount();
  const oldBody = logPanel.querySelector('.log-body');
  const scrollTop = oldBody ? oldBody.scrollTop : 0;
  unparsedSpan = null;
  logPanel.replaceChildren();
  logPanel.classList.toggle('collapsed', collapsed === true);
  if (visible === false) {
    logPanel.hidden = true;
    return;
  }
  logPanel.hidden = false;

  if (collapsed === true) {
    const pill = el('button', { type: 'button', class: 'log-pill', text: `Журнал (${shown.length})` });
    // Pointer clicks are resolved in makeDraggable; detail === 0 is a keyboard click.
    pill.addEventListener('click', (e) => {
      if (e.detail === 0) onToggle();
    });
    makeDraggable(pill, { onMove, onClick: () => onToggle() });
    logPanel.append(pill);
    applyLogPos();
    return;
  }

  const clearBtn = el('button', { type: 'button', text: 'Очистить' });
  clearBtn.addEventListener('click', () => onClear());
  const collapseBtn = el('button', { type: 'button', text: 'Свернуть' });
  collapseBtn.addEventListener('click', () => onToggle());

  unparsedSpan = el('span', { text: 'Нераспознанных строк: ' + unparsedText(unparsed) });
  const head = el('div', { class: 'log-head' }, [
    el('span', { class: 'log-title', text: 'Журнал' }),
    unparsedSpan,
    clearBtn,
    collapseBtn,
  ]);

  const body = el('div', { class: 'log-body' });
  if (shown.length === 0) {
    body.append(el('div', { class: 'log-empty', text: 'Записей нет' }));
  } else {
    const headRow = el(
      'tr',
      {},
      ['Время', 'Токен', 'Капа', 'Статус', 'Оригинал', 'ms', 'Сделка'].map((t) => el('th', { text: t })),
    );
    const tbody = el('tbody');
    for (const entry of shown) {
      const tr = el('tr');
      for (const c of entryCells(entry)) {
        const parts = [c.href ? link(c.text, c.href) : c.text];
        if (c.copy) parts.push(copyButton(c.copy));
        tr.append(el('td', {}, parts));
      }
      const trade = tradeButtons(tradeTarget(entry), buyAmounts, sellPercents, onTrade);
      tr.append(el('td', {}, trade ? [trade] : []));
      tbody.append(tr);
    }
    body.append(el('table', {}, [el('thead', {}, [headRow]), tbody]));
  }

  makeDraggable(head, { onMove });
  logPanel.append(head, body);
  body.scrollTop = scrollTop;
  applyLogPos();
}

// Updates only the unparsed-rows counter of the expanded panel; otherwise does nothing.
export function updateUnparsed(unparsed) {
  if (pendingRender) pendingRender[1] = unparsed;
  if (!unparsedSpan || !logPanel || logPanel.hidden) return;
  unparsedSpan.textContent = 'Нераспознанных строк: ' + unparsedText(unparsed);
}

// Short message about a trade on top of the card stack; removed after 8 s, no sound.
export function showNotice(text, ok) {
  mount();
  const card = el('div', { class: `card notice ${ok ? 'ok' : 'err'}`, text });
  stack.prepend(card);
  setTimeout(() => card.remove(), 8000);
}
