// Market-cap threshold tracker: fires once per mint (design D7).
export function createThresholdTracker() {
  const state = new Map(); // mint -> { mc, fired }

  function update(mint, mcUsd, threshold) {
    let entry = state.get(mint);
    if (!entry) {
      entry = { mc: null, fired: false };
      state.set(mint, entry);
    }
    if (typeof mcUsd === 'number') entry.mc = mcUsd;
    if (!entry.fired && typeof entry.mc === 'number' && entry.mc >= threshold) {
      entry.fired = true;
      return true;
    }
    return false;
  }

  function recheck(threshold) {
    const fired = [];
    for (const [mint, entry] of state) {
      if (!entry.fired && typeof entry.mc === 'number' && entry.mc >= threshold) {
        entry.fired = true;
        fired.push(mint);
      }
    }
    return fired;
  }

  function has(mint) {
    return state.has(mint);
  }

  return { update, recheck, has };
}
