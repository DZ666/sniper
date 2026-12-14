// Description similarity in 0..1 (design D5).

function words(text) {
  if (typeof text !== 'string') return [];
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\S+:\/\/\S+/g, ' ')
    .replace(/\S+\.[a-z]{2,}\S*/g, ' ')
    .replace(/[@$#]|\p{P}/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function trigrams(s) {
  const out = new Set();
  for (let i = 0; i + 3 <= s.length; i++) out.add(s.slice(i, i + 3));
  return out;
}

function intersectionSize(a, b) {
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n;
}

export function descriptionSimilarity(a, b) {
  const wa = words(a);
  const wb = words(b);
  if (wa.length < 4 || wb.length < 4) return 0;

  const setA = new Set(wa);
  const setB = new Set(wb);
  const common = intersectionSize(setA, setB);
  const jaccard = common / (setA.size + setB.size - common);
  const containment = common / Math.min(setA.size, setB.size);

  const tA = trigrams(wa.join(' '));
  const tB = trigrams(wb.join(' '));
  const dice = tA.size + tB.size === 0 ? 0 : (2 * intersectionSize(tA, tB)) / (tA.size + tB.size);

  return Math.max(jaccard, dice, containment);
}
