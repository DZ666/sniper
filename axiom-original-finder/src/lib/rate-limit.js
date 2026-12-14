// Sliding-window rate limiter (design D4).
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createRateLimiter({ max, windowMs, now = Date.now, sleep = defaultSleep }) {
  const issued = [];

  async function acquire() {
    for (;;) {
      const t = now();
      while (issued.length && issued[0] <= t - windowMs) issued.shift();
      if (issued.length < max) {
        issued.push(t);
        return;
      }
      await sleep(issued[0] + windowMs - t);
    }
  }

  return { acquire };
}
