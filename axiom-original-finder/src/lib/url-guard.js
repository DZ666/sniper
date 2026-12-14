// URL guard for token images (design D6).

// Only https: images, never from axiom.trade or its subdomains (design D6).
export function isFetchableImageUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  // Drop trailing dots so axiom.trade. is treated as axiom.trade (design D6).
  const host = u.hostname.toLowerCase().replace(/\.+$/, '');
  return host !== 'axiom.trade' && !host.endsWith('.axiom.trade');
}
