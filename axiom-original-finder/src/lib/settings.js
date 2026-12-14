// Settings defaults, validation and chrome.storage.sync access (design D9).
export const DEFAULTS = {
  enabled: true,
  feesThresholdSol: 1,
  descriptionThreshold: 0.6,
  ignoreCase: false,
  checkImage: true,
  sound: false,
  logOnPage: true,
  minOriginalAgeDays: 7,
  minAgeBondedDays: 14,
  minAgeNameDays: 30,
  logShowAll: false,
  buyAmountsSol: [0.01, 0.3, 0.5, 10],
  sellPercents: [25, 50, 100],
};

const BOOLEAN_KEYS = ['enabled', 'ignoreCase', 'checkImage', 'sound', 'logOnPage', 'logShowAll'];

export function validate(partial) {
  const errors = {};
  const input = partial && typeof partial === 'object' ? partial : {};
  for (const [key, value] of Object.entries(input)) {
    if (key === 'feesThresholdSol') {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 10000) {
        errors[key] = 'Порог fees — число больше 0 и не больше 10 000 SOL';
      }
    } else if (key === 'descriptionThreshold') {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0.3 || value > 1.0) {
        errors[key] = 'Похожесть — от 0.3 до 1.0';
      }
    } else if (key === 'minOriginalAgeDays') {
      if (!(Number.isInteger(value) && value >= 0 && value <= 365)) {
        errors[key] = 'Возраст оригинала — целое число дней от 0 до 365';
      }
    } else if (key === 'minAgeBondedDays') {
      if (!(Number.isInteger(value) && value >= 0 && value <= 365)) {
        errors[key] = 'Возраст сбонженного без лора — целое число дней от 0 до 365';
      }
    } else if (key === 'minAgeNameDays') {
      if (!(Number.isInteger(value) && value >= 0 && value <= 365)) {
        errors[key] = 'Возраст при совпадении только имени — целое число дней от 0 до 365';
      }
    } else if (key === 'buyAmountsSol') {
      if (
        !Array.isArray(value) ||
        value.length > 5 ||
        !value.every((a) => typeof a === 'number' && Number.isFinite(a) && a > 0 && a <= 100)
      ) {
        errors[key] = 'Суммы покупки — до 5 чисел больше 0 и не больше 100';
      }
    } else if (key === 'sellPercents') {
      if (
        !Array.isArray(value) ||
        value.length < 1 ||
        value.length > 5 ||
        !value.every((p) => Number.isInteger(p) && p >= 1 && p <= 100)
      ) {
        errors[key] = 'Проценты продажи — от 1 до 5 целых чисел от 1 до 100';
      }
    } else if (BOOLEAN_KEYS.includes(key)) {
      if (typeof value !== 'boolean') errors[key] = 'Должно быть да или нет';
    } else {
      errors[key] = 'Неизвестная настройка';
    }
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

export async function load() {
  return chrome.storage.sync.get(DEFAULTS);
}

export async function save(partial) {
  const { ok, errors } = validate(partial);
  if (!ok) return { ok, errors };
  await chrome.storage.sync.set(partial);
  return { ok, errors };
}
