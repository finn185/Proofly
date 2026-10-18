import { useEffect, useLayoutEffect, useRef } from "react";
import { createEscapeDispatcher } from "./escapeDismiss";

export { ESCAPE_PRIORITY } from "./escapeDismiss";

const dispatcher = createEscapeDispatcher();

/** Restoring keyboard focus must not open a tooltip that consumes the next Escape. */
export function focusAfterDismiss(target: HTMLElement | null | undefined) {
  if (!target) return;
  target.dataset.dismissFocus = "true";
  target.focus({ preventScroll: true });
  delete target.dataset.dismissFocus;
}

export function useEscapeDismiss(enabled: boolean, onDismiss: () => boolean | void, priority: number) {
  const latest = useRef(onDismiss);
  useLayoutEffect(() => { latest.current = onDismiss; });

  useEffect(() => {
    if (!enabled) return;
    const unregister = dispatcher.register(() => latest.current(), priority);
    if (dispatcher.size === 1) window.addEventListener("keydown", dispatcher.handleKeyDown);
    return () => {
      unregister();
      if (dispatcher.size === 0) window.removeEventListener("keydown", dispatcher.handleKeyDown);
    };
  }, [enabled, priority]);
}
