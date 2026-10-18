import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Check, CircleAlert, RotateCcw, X } from "lucide-react";

import { createNoticeClock, noticeDuration, type Notice } from "./noticeQueue";
import { useNoticePlacement } from "./useNoticePlacement";

function NoticeItem({ notice, onUndo, onDismiss, paused, covered, style, onMeasure }: { notice: Notice; onUndo: () => void; onDismiss: (id: number) => void; paused: boolean; covered: boolean; style: CSSProperties; onMeasure: (id: number, height: number) => void }) {
  const card = useRef<HTMLDivElement>(null);
  const duration = useRef(noticeDuration(notice)).current;
  const clock = useMemo(() => createNoticeClock(duration), [duration]);
  useEffect(() => {
    const element = card.current;
    if (!element) return;
    const observer = new ResizeObserver(() => onMeasure(notice.id, element.offsetHeight));
    observer.observe(element);
    return () => { observer.disconnect(); onMeasure(notice.id, 0); };
  }, [notice.id, onMeasure]);
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(notice.id), clock.resume());
    return () => { clearTimeout(timer); clock.pause(); };
  }, [clock, notice.id, paused, onDismiss]);
  return <div ref={card} className={`review-notice ${notice.error ? "is-error" : ""}`} style={style} data-covered={covered || undefined} aria-hidden={covered || undefined}>
    {notice.error ? <CircleAlert size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
    <span>{notice.message}</span>
    {notice.undo && <button type="button" tabIndex={covered ? -1 : undefined} onClick={() => { onDismiss(notice.id); onUndo(); }}><RotateCcw size={14} />Hoàn tác</button>}
    <button type="button" tabIndex={covered ? -1 : undefined} className="notice-close" aria-label={`Đóng thông báo: ${notice.message}`} onClick={() => onDismiss(notice.id)}><X size={14} /></button>
  </div>;
}

export default function ReviewNotice({ notices, onUndo, onDismiss }: { notices: Notice[]; onUndo: () => void; onDismiss: (id: number) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [heights, setHeights] = useState<Record<number, number>>({});
  const onMeasure = useCallback((id: number, height: number) => setHeights((previous) => {
    if ((previous[id] ?? 0) === height) return previous;
    const next = { ...previous };
    if (height) next[id] = height; else delete next[id];
    return next;
  }), []);
  useEffect(() => { const update = () => setHidden(document.hidden); document.addEventListener("visibilitychange", update); return () => document.removeEventListener("visibilitychange", update); }, []);
  useEffect(() => { if (!notices.length) { setHovered(false); setFocused(false); } }, [notices.length]);
  const expanded = hovered || focused;
  let offset = 0;
  const positions = new Map<number, number>();
  for (const notice of [...notices].reverse()) { positions.set(notice.id, offset); offset += (heights[notice.id] ?? 56) + 8; }
  const frontHeight = heights[notices[notices.length - 1]?.id] ?? 56;
  const height = notices.length ? expanded ? offset - 8 : frontHeight + (notices.length - 1) * 10 : 0;
  const stack = useRef<HTMLElement>(null);
  const position = useNoticePlacement(stack, notices.length > 0, height, expanded ? frontHeight : height);
  useLayoutEffect(() => { if (expanded && stack.current) stack.current.scrollTop = stack.current.scrollHeight; }, [expanded]);
  return createPortal(<>
    <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{notices[notices.length - 1]?.message}</span>
    <section ref={stack} className={`review-notice-stack ${expanded ? "is-expanded" : ""}`} style={{ left: position.left, top: position.top, width: position.width, height: notices.length ? position.height : 0, visibility: position.deferred ? 'hidden' : 'visible', overflowY: expanded && position.height < height ? 'auto' : undefined, "--front-height": `${frontHeight}px` } as CSSProperties} tabIndex={notices.length > 1 ? 0 : undefined} aria-label={`Thông báo${notices.length > 1 ? ` (${notices.length}) — Rê chuột hoặc focus để xem tất cả` : ""}`} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setFocused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <div className="review-notice-items" style={{ height }}>
    {notices.map((notice, index) => {
      const depth = notices.length - 1 - index;
      return <NoticeItem key={notice.id} notice={notice} onUndo={onUndo} onDismiss={onDismiss} onMeasure={onMeasure} paused={expanded || hidden || position.deferred} covered={!expanded && depth > 0} style={{ "--toast-offset": `${expanded ? positions.get(notice.id) : depth * 10}px`, "--toast-scale": expanded ? 1 : 1 - depth * .045, zIndex: index + 1 } as CSSProperties} />;
    })}
    </div>
  </section></>, document.body);
}
