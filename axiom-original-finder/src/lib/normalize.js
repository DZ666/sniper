// Name normalization for exact-name matching (design D5).
const INVISIBLE = /[\p{Cf}\p{Cc}\u00AD\uFE00-\uFE0F]/gu;

export function normalizeName(s, { ignoreCase = false } = {}) {
  if (typeof s !== 'string') return '';
  let out = s.normalize('NFKC').replace(INVISIBLE, '').trim().replace(/\s+/g, ' ');
  if (ignoreCase) out = out.toLowerCase();
  return out;
}
