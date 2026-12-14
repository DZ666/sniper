// Fills the Axiom trade form for one order and presses its submit button once (design D11).
// The only file of the extension that calls click(); it runs only for an order the user clicked.
import { sameTicker, amountText } from '../lib/trade.js';

function text(el) {
  return (el.innerText || '').trim().replace(/\s+/g, ' ');
}

function visible(el) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function executeTrade(order, notify) {
  try {
    const want = order.side === 'buy' ? 'Buy' : 'Sell';
    const other = want === 'Buy' ? 'Sell' : 'Buy';
    const deadline = Date.now() + 20000;
    const cancel = (reason) => notify('Сделка отменена: ' + reason, false);

    const scan = () => {
      if (location.pathname !== '/token/' + order.mint) return { reason: 'не та страница: адрес не совпал' };
      const found = [];
      for (const b of document.querySelectorAll('button')) {
        if (!visible(b)) continue;
        const m = text(b).match(/^(Buy|Sell) (\S+)$/);
        if (m && sameTicker(m[2], order.ticker)) found.push(b);
      }
      if (found.length === 0) return { reason: 'не нашёл кнопку сделки для ' + order.ticker };
      if (found.length > 1) return { reason: 'кнопок сделки несколько' };
      return { submit: found[0] };
    };

    let s = scan();
    while (!s.submit && Date.now() < deadline) {
      await sleep(500);
      s = scan();
    }
    if (!s.submit) return cancel(s.reason);
    let submit = s.submit;

    if (text(submit).startsWith(other + ' ')) {
      const tabs = [...document.querySelectorAll('button')].filter((b) => visible(b) && text(b) === want);
      if (tabs.length !== 1) return cancel('не нашёл вкладку ' + want);
      tabs[0].click();
      const until = Date.now() + 2000;
      let switched = null;
      while (Date.now() < until) {
        await sleep(200);
        const r = scan();
        if (r.submit && text(r.submit).startsWith(want + ' ')) {
          switched = r.submit;
          break;
        }
      }
      if (!switched) return cancel('не переключилось на ' + want);
      submit = switched;
    }

    const inputs = [...document.querySelectorAll('input[placeholder="0.0"]')].filter(visible);
    if (inputs.length !== 1) return cancel('поле суммы не найдено');
    const input = inputs[0];
    const box = input.parentElement?.parentElement;
    const percentMarks = box
      ? [...box.querySelectorAll('*')].filter((e) => e.children.length === 0 && visible(e) && text(e) === '%')
      : [];
    if (order.side === 'sell' && percentMarks.length === 0) return cancel('поле не в процентах');
    if (order.side === 'buy' && percentMarks.length > 0) return cancel('поле в процентах, а нужна сумма SOL');

    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(order.amount));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(300);
    if (Number(input.value) !== order.amount) return cancel('сумма не вписалась');

    const last = scan();
    if (last.submit !== submit || !text(submit).startsWith(want + ' ')) return cancel('страница изменилась');
    submit.click();
    notify('Нажал ' + text(submit) + ' на ' + amountText(order.side, order.amount), true);
  } catch (err) {
    notify('Сделка отменена: ошибка ' + err.message, false);
  }
}
