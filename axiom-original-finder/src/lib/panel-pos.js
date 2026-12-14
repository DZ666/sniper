// Position of the on-page log panel, kept inside the window (design D9). Pure: no DOM, no chrome.*.

function clampAxis(value, size, limit, margin) {
  const max = limit - size - margin;
  if (max < margin) return margin;
  return Math.min(Math.max(value, margin), max);
}

export function clampPos(pos, size, viewport, margin = 8) {
  if (!pos || !Number.isFinite(pos.left) || !Number.isFinite(pos.top)) return null;
  return {
    left: clampAxis(pos.left, size.width, viewport.width, margin),
    top: clampAxis(pos.top, size.height, viewport.height, margin),
  };
}
