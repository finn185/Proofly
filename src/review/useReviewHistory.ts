import { useCallback, useRef, useState } from "react";
import { createReviewHistory, type ReviewAction } from "./history";

export function useReviewHistory() {
  const history = useRef(createReviewHistory());
  const [, refresh] = useState(0);
  const record = useCallback((action: ReviewAction) => { history.current.record(action); refresh((n) => n + 1); }, []);
  const undo = useCallback(async () => { const pending = history.current.undo(); refresh(n => n + 1); try { return await pending; } finally { refresh(n => n + 1); } }, []);
  const redo = useCallback(async () => { const pending = history.current.redo(); refresh(n => n + 1); try { return await pending; } finally { refresh(n => n + 1); } }, []);
  const clear = useCallback(() => { history.current.clear(); refresh((n) => n + 1); }, []);
  return { record, undo, redo, clear, canUndo: history.current.canUndo, canRedo: history.current.canRedo };
}
