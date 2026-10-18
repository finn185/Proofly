import { useEffect, useRef } from "react";
import { isCanvasBackground } from "./canvasSelection";

export const PREVIEW_CANVAS_POINTER_DOWN = "proofly:preview-canvas-pointer-down";

export function useCanvasDeselect(enabled: boolean, onDeselect: () => void) {
  const latest = useRef(onDeselect);
  latest.current = onDeselect;
  useEffect(() => {
    if (!enabled) return;
    const handle = (event: PointerEvent) => {
      if (event.button === 0 && event.isPrimary && event.target instanceof Element && isCanvasBackground(event.target)) latest.current();
    };
    const handlePreview = (event: Event) => {
      if (event.target instanceof HTMLIFrameElement && isCanvasBackground(event.target)) latest.current();
    };
    document.addEventListener("pointerdown", handle, true);
    document.addEventListener(PREVIEW_CANVAS_POINTER_DOWN, handlePreview, true);
    return () => {
      document.removeEventListener("pointerdown", handle, true);
      document.removeEventListener(PREVIEW_CANVAS_POINTER_DOWN, handlePreview, true);
    };
  }, [enabled]);
}
