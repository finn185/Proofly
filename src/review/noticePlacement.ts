export type OverlayRect = { left: number; top: number; width: number; height: number };

/** Find a free vertical lane for the whole toast stack, with room for its controls. */
export function placeNoticeStack(bounds: OverlayRect, desiredHeight: number, minimumHeight: number, obstacles: OverlayRect[], compact = false) {
  const gap = 12;
  const left = bounds.left + gap;
  const top = bounds.top + gap;
  const right = bounds.left + bounds.width - gap;
  const bottom = Math.max(top, bounds.top + bounds.height - (compact ? 120 : 84));
  const width = Math.max(0, Math.min(380, right - left));
  const clampX = (x: number) => Math.max(left, Math.min(right - width, x));
  const columns = [...new Set([left, right - width, ...obstacles.flatMap((box) => [box.left - width - gap, box.left + box.width + gap])].map(clampX))];
  let best: { left: number; top: number; width: number; height: number; score: number } | undefined;
  for (const x of columns) {
    const blocked = obstacles.filter((box) => x < box.left + box.width + gap && x + width > box.left - gap)
      .map((box) => [Math.max(top, box.top - gap), Math.min(bottom, box.top + box.height + gap)])
      .filter(([start, end]) => start < end).sort((a, b) => a[0] - b[0]);
    let start = top;
    for (const [blockStart, blockEnd] of [...blocked, [bottom, bottom]]) {
      const height = Math.min(desiredHeight, blockStart - start);
      if (width > 0 && height >= minimumHeight) {
        const y = blockStart - height;
        // Prefer an uncut stack, then the familiar lower-left location.
        const score = (desiredHeight - height) * 10000 + Math.abs(x - left) + (bottom - height - y);
        if (!best || score < best.score) best = { left: Math.round(x), top: Math.round(y), width, height, score };
      }
      start = Math.max(start, blockEnd);
    }
  }
  return best ? { left: best.left, top: best.top, width: best.width, height: best.height, deferred: false }
    : { left, top, width, height: desiredHeight, deferred: true };
}
