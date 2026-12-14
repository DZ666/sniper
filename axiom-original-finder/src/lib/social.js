// Social link normalization into comparable keys (design D5).
export const GENERIC_HOSTS = [
  'pump.fun',
  't.me',
  'telegram.me',
  'linktr.ee',
  'dexscreener.com',
  'solscan.io',
  'axiom.trade',
  'gmgn.ai',
  'youtube.com',
  'tiktok.com',
  'instagram.com',
  'discord.gg',
  'discord.com',
];

const X_HOSTS = ['x.com', 'twitter.com', 'mobile.twitter.com'];

export function normalizeSocial(url) {
  if (typeof url !== 'string') return null;
  const raw = url.trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let u;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  let host = u.hostname.toLowerCase();
  if (!host) return null;
  if (host.startsWith('www.')) host = host.slice(4);
  const path = u.pathname.replace(/\/+$/, '');

  if (X_HOSTS.includes(host)) {
    const parts = path.split('/').filter(Boolean);
    if (parts[0] === 'i') {
      if (parts[1] === 'communities' && parts[2]) return `x:community:${parts[2]}`;
      if (parts[1] === 'status' && parts[2]) return `x:status:${parts[2]}`;
      if (parts[1] === 'web' && parts[2] === 'status' && parts[3]) return `x:status:${parts[3]}`;
      return `x:other:${parts.join('/')}`;
    }
    if (parts[1] === 'status' && parts[2]) return `x:status:${parts[2]}`;
    if (parts.length === 1) return `x:user:${parts[0].toLowerCase()}`;
    return `x:other:${parts.join('/')}`;
  }

  return `web:${host}${path}`;
}

export function isGenericKey(key) {
  if (typeof key !== 'string' || !key.startsWith('web:')) return false;
  const host = key.slice(4).split('/')[0];
  return GENERIC_HOSTS.some((g) => host === g || host.endsWith(`.${g}`));
}
