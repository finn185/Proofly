import { useCallback, useRef, useState } from "react";
import { enqueueNotice, type Notice } from "./noticeQueue";

export function useReviewNotices() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const sequence = useRef(0);
  const pushNotice = useCallback((message: string, options: { error?: boolean; undo?: boolean; dedupeKey?: string } = {}) => {
    const notice = { id: ++sequence.current, message, ...options };
    setNotices((items) => enqueueNotice(items, notice));
  }, []);
  const dismissNotice = useCallback((id: number) => setNotices((items) => items.filter((item) => item.id !== id)), []);
  const clearNotices = useCallback(() => setNotices([]), []);
  const invalidateUndo = useCallback(() => setNotices((items) => items.map((item) => item.undo ? { ...item, undo: false } : item)), []);
  return { notices, pushNotice, dismissNotice, clearNotices, invalidateUndo };
}
