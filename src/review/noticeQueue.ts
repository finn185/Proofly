export type Notice = { message: string; undo?: boolean; error?: boolean; id: number; dedupeKey?: string };
export const NOTICE_LIMIT = 3;
export function enqueueNotice(items: Notice[], notice: Notice): Notice[] {
  const previous = notice.undo ? items.map((item) => ({ ...item, undo: false })) : items;
  // Identical text may represent separate user actions. Only coalesce explicit keys.
  const retained = notice.dedupeKey ? previous.filter((item) => item.dedupeKey !== notice.dedupeKey) : previous;
  return [...retained, notice].slice(-NOTICE_LIMIT);
}
export function noticeDuration(notice: Notice) { return notice.error || notice.undo ? 7000 : 4000; }

/** Pausing resumes the remaining duration rather than granting a new full timeout. */
export function createNoticeClock(duration: number, now: () => number = Date.now) {
  let remaining = duration;
  let started: number | null = null;
  return {
    resume() { if (started === null) started = now(); return remaining; },
    pause() { if (started !== null) remaining = Math.max(0, remaining - (now() - started)); started = null; return remaining; },
  };
}
