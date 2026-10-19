/** Coalesce bursts, serialize snapshots, and discard reads invalidated in flight. */
export function liveRefresh(read: (signal: AbortSignal) => Promise<() => void>, onError: (error: unknown) => void) {
  const controller = new AbortController();
  let revision = 0;
  let running: Promise<void> | null = null;
  const refresh = (): Promise<void> => {
    revision++;
    if (running) return running;
    running = (async () => {
      let observed: number;
      do {
        observed = revision;
        try {
          const apply = await read(AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]));
          if (!controller.signal.aborted && observed === revision) apply();
        } catch (error) {
          if (!controller.signal.aborted && observed === revision) onError(error);
        }
      } while (!controller.signal.aborted && observed !== revision);
    })().finally(() => { running = null; });
    return running;
  };
  const foreground = () => { if (document.visibilityState === "visible" && navigator.onLine) void refresh(); };
  window.addEventListener("online", foreground);
  window.addEventListener("focus", foreground);
  window.addEventListener("proofly-review-saved", foreground);
  document.addEventListener("visibilitychange", foreground);
  // Also heals missed DELETEs and servers whose publication has not been enabled.
  const timer = window.setInterval(foreground, 10_000);
  return {
    refresh,
    dispose() {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("online", foreground);
      window.removeEventListener("focus", foreground);
      window.removeEventListener("proofly-review-saved", foreground);
      document.removeEventListener("visibilitychange", foreground);
    },
  };
}
