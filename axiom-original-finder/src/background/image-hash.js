// dHash of token images in the service worker (design D6).
import { isFetchableImageUrl } from '../lib/url-guard.js';

const W = 9;
const H = 8;
const TIMEOUT_MS = 3000;
const ALL_ONES = (1n << 64n) - 1n;
const THUMB = 80;

const cache = new Map(); // url -> { hash, thumb } (successful loads only)

export function dhashFromPixels(rgba, w, h) {
  if (!rgba || w !== W || h !== H || rgba.length < W * H * 4) return null;
  const lum = (x, y) => {
    const i = (y * W + x) * 4;
    return 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  };
  let hash = 0n;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W - 1; x++) {
      hash = (hash << 1n) | (lum(x, y) > lum(x + 1, y) ? 1n : 0n);
    }
  }
  if (hash === 0n || hash === ALL_ONES) return null;
  return hash;
}

// Encode bytes as a data: URL; btoa runs on chunks of at most 0x8000 bytes.
export function bytesToDataUrl(bytes, mime) {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

// One download gives both the dHash and an 80x80 PNG thumbnail (design D6).
async function loadImage(url) {
  if (!isFetchableImageUrl(url)) return null;
  if (cache.has(url)) return cache.get(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: controller.signal });
    if (!res.ok) return null;
    const bitmap = await createImageBitmap(await res.blob());
    let hash;
    let thumb;
    try {
      const canvas = new OffscreenCanvas(W, H);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, W, H);
      hash = dhashFromPixels(ctx.getImageData(0, 0, W, H).data, W, H);
      const thumbCanvas = new OffscreenCanvas(THUMB, THUMB);
      thumbCanvas.getContext('2d').drawImage(bitmap, 0, 0, THUMB, THUMB);
      const blob = await thumbCanvas.convertToBlob({ type: 'image/png' });
      thumb = bytesToDataUrl(new Uint8Array(await blob.arrayBuffer()), 'image/png');
    } finally {
      bitmap.close();
    }
    const result = { hash, thumb };
    cache.set(url, result);
    // Keep at most 200 images; Map keeps insertion order, so drop the oldest.
    if (cache.size > 200) cache.delete(cache.keys().next().value);
    return result;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function dhash(url) {
  return (await loadImage(url))?.hash ?? null;
}

export async function thumbnail(url) {
  return (await loadImage(url))?.thumb ?? null;
}
