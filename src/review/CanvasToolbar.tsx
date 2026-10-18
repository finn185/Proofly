import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Annotation } from "./types";

/** Keep object controls readable and inside the visible canvas, even for tiny nested strokes. */
export default function CanvasToolbar({ annotation, layerRef, children }: { annotation: Annotation; layerRef: RefObject<HTMLDivElement>; children: ReactNode }) {
  const toolbar = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 12, top: 80, visible: false });
  const update = useCallback(() => {
    const bounds = layerRef.current?.getBoundingClientRect();
    const canvas = layerRef.current?.closest('[data-demo-scroll]')?.getBoundingClientRect();
    const controls = toolbar.current;
    if (!bounds || !canvas || !controls) return;
    const x = bounds.left + annotation.x / 100 * bounds.width;
    const y = bounds.top + annotation.y / 100 * bounds.height;
    const bottom = y + annotation.h / 100 * bounds.height;
    const left = Math.round(Math.max(canvas.left + 12, Math.min(canvas.right - controls.offsetWidth - 12, x + annotation.w / 200 * bounds.width - controls.offsetWidth / 2)));
    const top = Math.round(Math.max(canvas.top + 12, Math.min(canvas.bottom - controls.offsetHeight - 80, y - controls.offsetHeight - 12)));
    const visible = bottom >= canvas.top && y <= canvas.bottom;
    setPosition((previous) => previous.left === left && previous.top === top && previous.visible === visible ? previous : { left, top, visible });
  }, [annotation.x, annotation.y, annotation.w, annotation.h, layerRef]);
  useLayoutEffect(update, [update]);
  useEffect(() => {
    let frame = 0;
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    const observer = new ResizeObserver(schedule);
    if (toolbar.current) observer.observe(toolbar.current);
    if (layerRef.current) {
      observer.observe(layerRef.current);
      const canvas = layerRef.current.closest('[data-demo-scroll]');
      if (canvas) observer.observe(canvas);
    }
    window.addEventListener('scroll', schedule, true); window.addEventListener('resize', schedule);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule, true); window.removeEventListener('resize', schedule); };
  }, [layerRef, update]);
  return createPortal(<div ref={toolbar} className="annotation-actions" role="toolbar" aria-label="Thao tác hình vẽ đã chọn" data-canvas-controls style={{ position: "fixed", left: position.left, top: position.top, transform: "none", visibility: position.visible ? "visible" : "hidden" }} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>{children}</div>, document.body);
}
