// Threshold tracker (pair fees, SOL): fires once per mint (design D7).
export function createThresholdTracker() {
  const state = new Map(); // mint -> { value, fired }

  function update(mint, value, threshold) {
    let entry = state.get(mint);
    if (!entry) {
      entry = { value: null, fired: false };
      state.set(mint, entry);
    }
    if (typeof value === 'number') entry.value = value;
    if (!entry.fired && typeof entry.value === 'number' && entry.value >= threshold) {
      entry.fired = true;
      return true;
    }
    return false;
  }

  function recheck(threshold) {
    const fired = [];
    for (const [mint, entry] of state) {
      if (!entry.fired && typeof entry.value === 'number' && entry.value >= threshold) {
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
