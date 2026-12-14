// Candidate selection, lore confirmation, image match and original pick (design D5).
// Tokens are TokenInfo objects (design D4).
import { normalizeName } from './normalize.js';
import { normalizeSocial, isGenericKey } from './social.js';
import { descriptionSimilarity } from './similarity.js';

export function isCandidate(newTok, cand, { ignoreCase = false } = {}) {
  if (!newTok || !cand) return false;
  if (typeof cand.mint !== 'string' || /^0x[0-9a-fA-F]{40}$/.test(cand.mint)) return false;
  if (cand.mint === newTok.mint) return false;
  if (!(cand.createdAt < newTok.createdAt)) return false;
  const a = normalizeName(newTok.name, { ignoreCase });
  const b = normalizeName(cand.name, { ignoreCase });
  return a !== '' && a === b;
}

// A fresh clone is not an original: the candidate must be complete (bonded) or at least minAgeDays older.
export function isOldEnough(newTok, cand, { minAgeDays = 7 } = {}) {
  return cand.complete === true || newTok.createdAt - cand.createdAt >= minAgeDays * 86400000;
}

function socialKeys(tok) {
  const keys = new Set();
  for (const url of [tok.twitter, tok.website]) {
    const key = normalizeSocial(url);
    if (key) keys.add(key);
  }
  return keys;
}

function hasPostLink(keys) {
  for (const k of keys) {
    if (k.startsWith('x:status:') || k.startsWith('x:community:')) return true;
  }
  return false;
}

export function loreMatch(newTok, cand, { descriptionThreshold = 0.6 } = {}) {
  const reasons = [];
  let confirmed = false;
  const keysA = socialKeys(newTok);
  const keysB = socialKeys(cand);
  const bothWithoutPosts = !hasPostLink(keysA) && !hasPostLink(keysB);

  let tweet = false;
  let community = false;
  let profile = false;
  let website = false;
  for (const key of keysA) {
    if (!keysB.has(key)) continue;
    if (key.startsWith('x:status:')) tweet = true;
    else if (key.startsWith('x:community:')) community = true;
    else if (key.startsWith('x:user:')) {
      if (bothWithoutPosts) profile = true;
    } else if (key.startsWith('web:')) {
      if (!isGenericKey(key)) website = true;
    }
  }
  if (tweet) reasons.push('tweet');
  if (community) reasons.push('community');
  if (profile) reasons.push('profile');
  if (website) reasons.push('website');
  if (tweet || community || profile || website) confirmed = true;

  const sim = descriptionSimilarity(newTok.description, cand.description);
  if (sim >= descriptionThreshold) {
    reasons.push(`description:${sim.toFixed(2)}`);
    confirmed = true;
  }

  const tickerA = normalizeName(newTok.symbol);
  if (tickerA !== '' && tickerA === normalizeName(cand.symbol)) reasons.push('ticker');

  return { confirmed, reasons };
}

// Three age thresholds (design D5): shared lore -> minOriginalAgeDays (or bonded),
// bonded without lore -> minAgeBondedDays, name only -> minAgeNameDays. Inclusive.
export function judgeCandidate(
  newTok,
  cand,
  { descriptionThreshold, minOriginalAgeDays = 7, minAgeBondedDays = 14, minAgeNameDays = 30 } = {},
) {
  const DAY = 86400000;
  const age = newTok.createdAt - cand.createdAt;
  const lm = loreMatch(newTok, cand, { descriptionThreshold });
  const bonded = cand.complete === true;
  if (lm.confirmed && (age >= minOriginalAgeDays * DAY || bonded)) {
    return { confirmed: true, lore: true, reasons: bonded ? [...lm.reasons, 'bonded'] : [...lm.reasons] };
  }
  if (bonded && age >= minAgeBondedDays * DAY) {
    return { confirmed: true, lore: lm.confirmed, reasons: [...lm.reasons, 'bonded'] };
  }
  if (age >= minAgeNameDays * DAY) {
    return { confirmed: true, lore: lm.confirmed, reasons: lm.confirmed ? [...lm.reasons] : [...lm.reasons, 'name-only'] };
  }
  return { confirmed: false, lore: false, reasons: lm.reasons };
}

function hamming(a, b) {
  let x = a ^ b;
  let n = 0;
  while (x > 0n) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

export function imageMatch(hashA, hashB) {
  if (typeof hashA !== 'bigint' || typeof hashB !== 'bigint') return 'unknown';
  const d = hamming(hashA, hashB);
  if (d <= 5) return 'same';
  if (d <= 10) return 'similar';
  return 'different';
}

const IMAGE_RANK = { same: 0, similar: 1, different: 2, unknown: 2 };

// scored: Array<TokenInfo & { confirmed, reasons, image, dexPaid }>.
// Confirmed entries are ranked by: paid DexScreener profile first, then complete (bonded),
// then shared lore, then earliest createdAt, then image match (same, similar, the rest).
// Returns { original, others } where others holds up to 2 next confirmed entries.
export function pickOriginal(scored) {
  const confirmed = (Array.isArray(scored) ? scored : []).filter((s) => s && s.confirmed);
  confirmed.sort((a, b) => {
    const paid = (b.dexPaid === true) - (a.dexPaid === true);
    if (paid !== 0) return paid;
    const complete = (b.complete === true) - (a.complete === true);
    if (complete !== 0) return complete;
    const lore = (b.lore === true) - (a.lore === true);
    if (lore !== 0) return lore;
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return (IMAGE_RANK[a.image] ?? 2) - (IMAGE_RANK[b.image] ?? 2);
  });
  return { original: confirmed[0] ?? null, others: confirmed.slice(1, 3) };
}
