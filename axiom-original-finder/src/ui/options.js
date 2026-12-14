// Options page: edit settings, show validation errors next to fields (design D9).
import { load, save } from '../lib/settings.js';
import { parseList } from '../lib/trade.js';

const form = document.getElementById('form');
const status = document.getElementById('status');
const BOOLEAN_FIELDS = ['enabled', 'ignoreCase', 'checkImage', 'sound', 'logOnPage', 'logShowAll'];
const NUMBER_FIELDS = ['feesThresholdSol', 'descriptionThreshold', 'minOriginalAgeDays', 'minAgeBondedDays', 'minAgeNameDays'];
const LIST_FIELDS = ['buyAmountsSol', 'sellPercents'];

function showErrors(errors) {
  for (const node of form.querySelectorAll('[data-error]')) {
    node.textContent = errors[node.dataset.error] ?? '';
  }
}

async function render() {
  const s = await load();
  for (const key of BOOLEAN_FIELDS) form.elements[key].checked = s[key];
  for (const key of NUMBER_FIELDS) form.elements[key].value = String(s[key]);
  for (const key of LIST_FIELDS) form.elements[key].value = s[key].join(', ');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  status.textContent = '';
  const partial = {};
  for (const key of BOOLEAN_FIELDS) partial[key] = form.elements[key].checked;
  for (const key of NUMBER_FIELDS) {
    const raw = form.elements[key].value.trim();
    partial[key] = raw === '' ? NaN : Number(raw);
  }
  // A list that does not parse is sent as the raw string, so validate shows the error.
  for (const key of LIST_FIELDS) {
    const raw = form.elements[key].value;
    const parsed = parseList(raw);
    partial[key] = parsed === null ? raw : parsed;
  }
  const { ok, errors } = await save(partial);
  showErrors(errors);
  if (ok) {
    status.textContent = 'Сохранено';
    await render();
  }
});

render();
