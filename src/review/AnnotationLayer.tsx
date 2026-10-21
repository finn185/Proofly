import { memo, useCallback, useMemo, useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { MessageSquare, Trash2 } from "lucide-react";
import { MARKUP_COLORS, type Annotation, type IssueArea, type MarkupToolId, type ToolId } from "@/review/types";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { isDrawableAnnotation, resizeIssueArea } from "./geometry";
import { useCanvasDeselect } from "./useCanvasDeselect";
import { useReviewSurfaceScale } from "./ReviewSurface";
import { annotationHits, chooseAnnotationHit } from "./annotationHitTest";
import { useDocumentHeight, useLegacyDocumentHeight, projectArea, type DocumentPoint } from "./documentCoordinates";
import CanvasToolbar from "./CanvasToolbar";
import { sameValue } from "./collaboration";

type Point = { x: number; y: number };
type Gesture = {
  id: string;
  start: Point;
  original: Annotation;
  mode: "draw" | "move" | "nw" | "ne" | "sw" | "se";
  bounds?: DOMRect;
  moved?: boolean;
};

const clamp = (n: number, min = 0, max = 100) => Math.min(max, Math.max(min, n));

/**
 * Professional Figma Vector Arrow:
 * Renders an undistorted vector shaft, start anchor circle, and sharp aerodynamic arrowhead.
 */
export function FigmaVectorArrow({
  start,
  end,
  box,
  layerW,
  layerH,
  isSelected,
  color = "#087BFF",
  canSelect,
  annotationId,
  onPointerDown,
  onClick,
}: {
  start: Point;
  end: Point;
  box: { x: number; y: number; w: number; h: number };
  layerW: number;
  layerH: number;
  isSelected: boolean;
  color?: string;
  canSelect?: boolean;
  annotationId?: string;
  onPointerDown?: (e: React.PointerEvent) => void;
  onClick?: (e: React.MouseEvent) => void;
}) {
  // Convert layer-percentage coordinates to un-distorted pixel coordinates
  const sX = (start.x / 100) * layerW;
  const sY = (start.y / 100) * layerH;
  const eX = (end.x / 100) * layerW;
  const eY = (end.y / 100) * layerH;

  const bX = (box.x / 100) * layerW;
  const bY = (box.y / 100) * layerH;
  const bW = Math.max(1, (box.w / 100) * layerW);
  const bH = Math.max(1, (box.h / 100) * layerH);

  // Position inside annotation SVG (1:1 aspect ratio viewBox)
  const p1 = { x: sX - bX, y: sY - bY };
  const p2 = { x: eX - bX, y: eY - bY };

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  const strokeColor = color || (isSelected ? "#0055F4" : "#087BFF");

  if (len < 3) {
    return (
      <svg viewBox={`0 0 ${bW} ${bH}`} className="figma-arrow-svg" aria-hidden="true">
        <circle cx={p1.x} cy={p1.y} r="3.5" fill={strokeColor} />
      </svg>
    );
  }

  // Aerodynamic Figma arrowhead geometry:
  // - 15px length, 12px width with a 3px recessed notch for shaft connection
  const headLen = Math.min(16, Math.max(8, len * 0.4));
  const headWidth = Math.min(13, headLen * 0.85);
  const headNotch = headLen * 0.22;

  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  // Arrow tip
  const tipX = p2.x;
  const tipY = p2.y;

  // Wings
  const w1X = tipX - headLen * cos + (headWidth / 2) * sin;
  const w1Y = tipY - headLen * sin - (headWidth / 2) * cos;
  const w2X = tipX - headLen * cos - (headWidth / 2) * sin;
  const w2Y = tipY - headLen * sin + (headWidth / 2) * cos;

  // Notch at base where shaft terminates cleanly
  const notchX = tipX - (headLen - headNotch) * cos;
  const notchY = tipY - (headLen - headNotch) * sin;

  return (
    <svg
      viewBox={`0 0 ${bW} ${bH}`}
      className="figma-arrow-svg"
      style={{ filter: "drop-shadow(0 1.5px 2px rgba(0,0,0,0.22))" }}
      aria-hidden="true"
    >
      {/* Shaft Line */}
      <line
        x1={p1.x}
        y1={p1.y}
        x2={notchX}
        y2={notchY}
        stroke={strokeColor}
        strokeWidth={isSelected ? 3 : 2.5}
        strokeLinecap="round"
      />

      {/* Start Anchor Node */}
      <circle
        cx={p1.x}
        cy={p1.y}
        r={isSelected ? 4 : 3.5}
        fill="white"
        stroke={strokeColor}
        strokeWidth="2"
      />

      {/* Vector Arrowhead */}
      <polygon
        points={`${tipX},${tipY} ${w1X},${w1Y} ${notchX},${notchY} ${w2X},${w2Y}`}
        fill={strokeColor}
        stroke={strokeColor}
        strokeWidth="1"
        strokeLinejoin="round"
      />

      {/* Interactive Hit Stroke (only the arrow line and tip capture clicks, rest of box is hollow) */}
      {canSelect && (
        <>
          <line
            x1={p1.x}
            y1={p1.y}
            x2={tipX}
            y2={tipY}
            stroke="transparent"
            strokeWidth="24"
            strokeLinecap="round"
            data-annotation-target={annotationId}
            style={{ pointerEvents: "stroke", cursor: "grab" }}
            onPointerDown={onPointerDown}
            onClick={onClick}
          />
          <polygon
            points={`${tipX},${tipY} ${w1X},${w1Y} ${notchX},${notchY} ${w2X},${w2Y}`}
            fill="transparent"
            stroke="transparent"
            strokeWidth="12"
            data-annotation-target={annotationId}
            style={{ pointerEvents: "all", cursor: "grab" }}
            onPointerDown={onPointerDown}
            onClick={onClick}
          />
        </>
      )}
    </svg>
  );
}

export default memo(function AnnotationLayer({
  tool,
  markup,
  color = "#087BFF",
  onColorChange,
  scope,
  readOnly,
  onComment: saveComment,
  value: storedValue,
  onChange: saveChanges,
  selectedIssueId,
  highlightedId = null,
  onSelectionChange,
  draftAnnotationId,
}: {
  tool: ToolId | null;
  markup: MarkupToolId;
  color?: string;
  onColorChange?: (color: string) => void;
  scope: string;
  readOnly: boolean;
  onComment: (point: DocumentPoint, area?: IssueArea, annotationId?: string) => boolean;
  value: Annotation[];
  onChange: (next: Annotation[], label: string, before?: Annotation[]) => void;
  selectedIssueId: string | null;
  highlightedId?: string | null;
  onSelectionChange: (id: string | null) => void;
  draftAnnotationId?: string;
}) {
  const documentHeight = useDocumentHeight();
  const legacyHeight = useLegacyDocumentHeight();
  const value = useMemo(() => storedValue.map(item => item.scope === scope ? { ...projectArea(item, item.documentHeight ?? legacyHeight, documentHeight), documentHeight } : item), [storedValue, scope, documentHeight, legacyHeight]);
  const onChange = useCallback((next: Annotation[], label: string) => {
    // Compare against the gesture's own baseline, not a snapshot received mid-drag.
    const converted = next.map(item => {
      const original = value.find(previous => previous.id === item.id);
      if (original && sameValue(original, item)) return storedValue.find(previous => previous.id === item.id)!;
      return item.scope === scope ? { ...item, documentHeight } : item;
    });
    saveChanges(converted, label, storedValue);
  }, [saveChanges, scope, documentHeight, value, storedValue]);
  const onComment = (point: DocumentPoint, area?: IssueArea, id?: string) => saveComment({ ...point, documentHeight }, area, id);
  const [annotations, setLocalAnnotations] = useState<Annotation[]>(value);
  const displayScale = useReviewSurfaceScale();
  const liveAnnotations = useRef(value);
  const setAnnotations = useCallback((update: Annotation[] | ((items: Annotation[]) => Annotation[])) => {
    const next = typeof update === "function" ? update(liveAnnotations.current) : update;
    liveAnnotations.current = next;
    setLocalAnnotations(next);
  }, []);
  const editAnnotations = useCallback((label: string, update: (items: Annotation[]) => Annotation[]) => {
    const next = update(liveAnnotations.current);
    setAnnotations(next);
    onChange(next, label);
  }, [onChange, setAnnotations]);
  const [selected, setSelected] = useState<string | null>(null);

  const layer = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const lastPointer = useRef<Point | null>(null);
  const gestureCleanup = useRef<(() => void) | null>(null);
  const cancelledClick = useRef<string | null>(null);
  const moveRaf = useRef<number | null>(null);
  const pendingMove = useRef<{ p: Point; isShift: boolean } | null>(null);
  const [isGesturing, setIsGesturing] = useState(false);
  const [layerSize, setLayerSize] = useState({ width: 1000, height: 700 });
  useEffect(() => { if (!gesture.current) setAnnotations(value); }, [value, setAnnotations]);
  useEffect(() => { onSelectionChange(selected); }, [selected, onSelectionChange]);
  useEffect(() => { if (selectedIssueId) setSelected(null); }, [selectedIssueId]);
  useEffect(() => { if (selected && !value.some((item) => item.id === selected) && !gesture.current) setSelected(null); }, [value, selected]);
  useCanvasDeselect(selected !== null, () => setSelected(null));

  const cancelGesture = useCallback(() => {
    gestureCleanup.current?.();
    if (moveRaf.current !== null) cancelAnimationFrame(moveRaf.current);
    moveRaf.current = null;
    pendingMove.current = null;
    const pending = gesture.current;
    gesture.current = null;
    if (pending) {
      cancelledClick.current = pending.id;
      setAnnotations((items) => pending.mode === "draw"
        ? items.filter((item) => item.id !== pending.id)
        : items.map((item) => item.id === pending.id ? pending.original : item));
    }
    setIsGesturing(false);
  }, []);

  useEffect(() => {
    cancelGesture();
    setAnnotations(value);
    window.addEventListener("blur", cancelGesture);
    return () => {
      window.removeEventListener("blur", cancelGesture);
      gestureCleanup.current?.();
      if (moveRaf.current !== null) cancelAnimationFrame(moveRaf.current);
      moveRaf.current = null;
      pendingMove.current = null;
    };
  }, [scope, tool, markup, readOnly, cancelGesture, displayScale]);

  useEffect(() => setSelected(null), [scope, readOnly, tool, markup]);

  const canSelect = !readOnly && tool === "select";
  const canDraw = !readOnly && tool === "markup";
  const canEdit = canSelect || canDraw;
  useEscapeDismiss(true, () => {
    if (!gesture.current) return false;
    cancelGesture();
    setSelected(null);
  }, ESCAPE_PRIORITY.gesture);
  useEscapeDismiss(canEdit && selected !== null, () => setSelected(null), ESCAPE_PRIORITY.selection);
  const visible = annotations.filter(
    (annotation) =>
      annotation.scope === scope &&
      (annotation.id !== draftAnnotationId || annotation.kind === "arrow" || annotation.kind === "pen") &&
      (gesture.current?.id === annotation.id || isDrawableAnnotation(annotation, layerSize.width, layerSize.height))
  );

  // Measure layer pixel size to ensure 1:1 pixel aspect ratio for squares, circles, and straight lines
  useEffect(() => {
    if (!layer.current) return;
    const updateSize = () => {
      if (layer.current) {
        const rect = { width: layer.current.offsetWidth, height: layer.current.offsetHeight };
        if (rect.width > 0 && rect.height > 0) {
          setLayerSize((previous) => previous.width === rect.width && previous.height === rect.height ? previous : { width: rect.width, height: rect.height });
        }
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(layer.current);
    window.addEventListener("resize", updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  // Escape is dispatched once by useEscapeDismiss; these keys edit the canvas.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || (event.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="menu"], [role="dialog"]')) return;

      if (event.type === "keydown" && canEdit && (event.key === "Delete" || event.key === "Backspace") && selected) {
        event.preventDefault();
        editAnnotations("Deleted markup", (items) => items.filter((item) => item.id !== selected));
        setSelected(null);
      }

      // Real-time Shift toggle while drawing
      if (event.key === "Shift" && gesture.current && lastPointer.current) {
        const isShift = event.type === "keydown";
        applyMove(lastPointer.current, isShift);
      }
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, [canEdit, selected, cancelGesture, editAnnotations]);

  function point(event: PointerEvent | { clientX: number; clientY: number }, cachedBounds?: DOMRect): Point {
    const bounds = cachedBounds || gesture.current?.bounds || layer.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return { x: 0, y: 0 };
    return {
      x: clamp(((event.clientX - bounds.left) / bounds.width) * 100),
      y: clamp(((event.clientY - bounds.top) / bounds.height) * 100),
    };
  }

  function handleItemClick(event: React.MouseEvent, annotation: Annotation) {
    event.stopPropagation();
    if (cancelledClick.current === annotation.id) { cancelledClick.current = null; return; }
    // Selection is resolved once on pointerdown, before a possible move/resize.
  }

  function start(event: PointerEvent, annotation?: Annotation, mode: Gesture["mode"] = "draw") {
    if (event.button !== 0 || !canEdit || annotation && !canSelect) return;
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    event.preventDefault();
    event.stopPropagation();

    const targetElement = event.currentTarget as HTMLElement | null;
    const pointerId = event.pointerId;
    try {
      targetElement?.setPointerCapture?.(pointerId);
    } catch {
      // ignore
    }

    const bounds = layer.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return;
    cancelGesture();
    cancelledClick.current = null;
    const position = point(event, bounds);
    lastPointer.current = position;

    if (annotation && mode === "move") annotation = chooseAnnotationHit(annotationHits(visible, position, bounds.width, bounds.height), selected, event.altKey) ?? annotation;

    if (!annotation && tool !== "markup") {
      setSelected(null);
      return;
    }

    const defaultMarkupColor = markup === "highlight" ? (color && color !== "#087BFF" ? color : "#eab308") : (color || "#087BFF");
    const item: Annotation =
      annotation ?? {
        id: crypto.randomUUID(),
        scope,
        kind: markup,
        color: defaultMarkupColor,
        ...position,
        w: 0.1,
        h: 0.1,
        points: [position, position],
        note: "Note",
      };

    if (!annotation) {
      item.x = clamp(item.x, 0, 100 - item.w);
      item.y = clamp(item.y, 0, 100 - item.h);
      setAnnotations((items) => [...items, item]);
    }

    setSelected(item.id);

    gesture.current = { id: item.id, start: position, original: item, mode, bounds };
    setIsGesturing(true);

    function onGlobalPointerMove(e: globalThis.PointerEvent) {
      if (e.pointerId !== event.pointerId) return;
      const current = gesture.current;
      if (!current) return;
      if (current.mode !== "draw" && !current.moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 2) return;
      current.moved = true;
      const p = point(e, bounds);
      lastPointer.current = p;
      pendingMove.current = { p, isShift: e.shiftKey };

      if (moveRaf.current === null) {
        moveRaf.current = requestAnimationFrame(() => {
          moveRaf.current = null;
          if (pendingMove.current) {
            applyMove(pendingMove.current.p, pendingMove.current.isShift);
          }
        });
      }
    }

    function cleanup() {
      try {
        if (targetElement?.hasPointerCapture?.(pointerId)) {
          targetElement.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      window.removeEventListener("pointermove", onGlobalPointerMove);
      window.removeEventListener("pointerup", onGlobalPointerUp);
      window.removeEventListener("pointercancel", onGlobalPointerUp);
      gestureCleanup.current = null;
    }

    function onGlobalPointerUp(e: globalThis.PointerEvent) {
      if (e.pointerId !== event.pointerId) return;
      if (e.type === "pointercancel") { cancelGesture(); return; }
      onGlobalPointerMove(e);
      cleanup();
      if (moveRaf.current !== null) {
        cancelAnimationFrame(moveRaf.current);
        moveRaf.current = null;
      }
      if (pendingMove.current) {
        applyMove(pendingMove.current.p, pendingMove.current.isShift);
        pendingMove.current = null;
      }

      const drag = gesture.current;
      setIsGesturing(false);
      if (!drag) return;

      if (drag.mode === "move" && drag.moved) {
        setLocalAnnotations(liveAnnotations.current);
      }

      let shouldCommit = Boolean(drag.moved);
      if (drag.mode === "draw") {
        const drawn = liveAnnotations.current.find((item) => item.id === drag.id);
        if (!drawn || !isDrawableAnnotation(drawn, drag.bounds?.width ?? layerSize.width, drag.bounds?.height ?? layerSize.height)) {
          setAnnotations((items) => items.filter((item) => item.id !== drag.id));
          setSelected(null);
          shouldCommit = false;
        } else {
          setSelected(drag.id);
          shouldCommit = true;
        }
      }

      gesture.current = null;
      if (shouldCommit) onChange(liveAnnotations.current, drag.mode === "draw" ? "Added markup" : drag.mode === "move" ? "Moved markup" : "Resized markup");
    }

    window.addEventListener("pointermove", onGlobalPointerMove, { passive: false });
    window.addEventListener("pointerup", onGlobalPointerUp, { passive: false });
    window.addEventListener("pointercancel", onGlobalPointerUp, { passive: false });
    gestureCleanup.current = cleanup;
  }

  /**
   * Applies pointer position and Shift constraints:
   * - Pen with Shift: straight line from origin snapped to 0°, 45°, 90°, etc.
   * - Rectangle with Shift: equal pixel width and height (1:1 square).
   * - Circle with Shift: equal pixel width and height (1:1 circle).
   * - Arrow with Shift: angle snapped to 0°, 45°, 90°, 135°, 180°, etc.
   */
  function applyMove(p: Point, isShift: boolean) {
    const drag = gesture.current;
    if (!drag) return;

    const { original: a, start: origin, mode } = drag;
    const layerW = drag.bounds?.width || 1000;
    const layerH = drag.bounds?.height || 700;

    if (mode === "move") {
      const newX = clamp(a.x + p.x - origin.x, 0, 100 - a.w);
      const newY = clamp(a.y + p.y - origin.y, 0, 100 - a.h);
      const shiftX = newX - a.x;
      const shiftY = newY - a.y;
      liveAnnotations.current = liveAnnotations.current.map((item) =>
        item.id !== drag.id
          ? item
          : {
              ...item,
              x: newX,
              y: newY,
              points: a.points.map((pt) => ({ x: pt.x + shiftX, y: pt.y + shiftY })),
            }
      );
      const node = layer.current?.querySelector<HTMLElement>(`[data-annotation-id="${drag.id}"]`);
      if (node) {
        node.style.left = `${newX}%`;
        node.style.top = `${newY}%`;
      } else {
        setLocalAnnotations(liveAnnotations.current);
      }
      return;
    }

    setAnnotations((items) =>
      items.map((item) => {
        if (item.id !== drag.id) return item;

        if (mode === "draw") {
          let targetP = p;

          // 1. RECTANGLE / CIRCLE / HIGHLIGHT: Constrain to 1:1 Aspect Ratio (Square / Circle)
          if (isShift && (item.kind === "rectangle" || item.kind === "circle" || item.kind === "highlight")) {
            const dxPx = ((p.x - origin.x) / 100) * layerW;
            const dyPx = ((p.y - origin.y) / 100) * layerH;
            const sizePx = Math.max(Math.abs(dxPx), Math.abs(dyPx));
            const signX = p.x >= origin.x ? 1 : -1;
            const signY = p.y >= origin.y ? 1 : -1;
            const wPct = (sizePx / layerW) * 100;
            const hPct = (sizePx / layerH) * 100;

            targetP = {
              x: clamp(origin.x + signX * wPct, 0, 100),
              y: clamp(origin.y + signY * hPct, 0, 100),
            };
          }

          // 2. PEN: When Shift is pressed, draw a straight line snapped to 0°, 45°, 90°, etc.
          else if (item.kind === "pen") {
            if (isShift) {
              const dxPx = ((p.x - origin.x) / 100) * layerW;
              const dyPx = ((p.y - origin.y) / 100) * layerH;
              const distPx = Math.hypot(dxPx, dyPx);
              const angleRad = Math.atan2(dyPx, dxPx);
              const snapStep = Math.PI / 4; // 45 degrees
              const snappedAngle = Math.round(angleRad / snapStep) * snapStep;

              const snappedPx = {
                x: (origin.x / 100) * layerW + distPx * Math.cos(snappedAngle),
                y: (origin.y / 100) * layerH + distPx * Math.sin(snappedAngle),
              };

              targetP = {
                x: clamp((snappedPx.x / layerW) * 100, 0, 100),
                y: clamp((snappedPx.y / layerH) * 100, 0, 100),
              };
            }
          }

          // 3. ARROW: When Shift is pressed, snap angle to 0°, 45°, 90°, etc.
          else if (item.kind === "arrow") {
            if (isShift) {
              const dxPx = ((p.x - origin.x) / 100) * layerW;
              const dyPx = ((p.y - origin.y) / 100) * layerH;
              const distPx = Math.hypot(dxPx, dyPx);
              const angleRad = Math.atan2(dyPx, dxPx);
              const snapStep = Math.PI / 4; // 45 degrees
              const snappedAngle = Math.round(angleRad / snapStep) * snapStep;

              const snappedPx = {
                x: (origin.x / 100) * layerW + distPx * Math.cos(snappedAngle),
                y: (origin.y / 100) * layerH + distPx * Math.sin(snappedAngle),
              };

              targetP = {
                x: clamp((snappedPx.x / layerW) * 100, 0, 100),
                y: clamp((snappedPx.y / layerH) * 100, 0, 100),
              };
            }
          }

          // Calculate points array
          const points =
            item.kind === "pen"
              ? isShift
                ? [origin, targetP]
                : [...item.points, targetP]
              : [origin, targetP];

          // Pen bounds grow incrementally instead of scanning the full stroke each frame.
          const freehand = item.kind === "pen" && !isShift && item.points.length > 2;
          const minX = Math.min(freehand ? item.x : origin.x, targetP.x);
          const minY = Math.min(freehand ? item.y : origin.y, targetP.y);
          const maxX = Math.max(freehand ? item.x + item.w : origin.x, targetP.x);
          const maxY = Math.max(freehand ? item.y + item.h : origin.y, targetP.y);

          return {
            ...item,
            x: minX,
            y: minY,
            w: Math.max(0.4, maxX - minX),
            h: Math.max(0.4, maxY - minY),
            points,
            reverseX: targetP.x < origin.x,
            reverseY: targetP.y < origin.y,
          };
        }

        const result = resizeIssueArea(a, { x: a.x, y: a.y }, mode, p.x - origin.x, p.y - origin.y, layerW, layerH, isShift);
        return { ...item, ...result.area };
      })
    );
  }

  return (
    <div
      ref={layer}
      className={`annotation-layer ${selected && canEdit ? "has-selection" : ""} ${canDraw ? "is-drawing" : ""} ${
        isGesturing ? "is-dragging" : ""
      }`}
      aria-label="Annotations"
      data-review-gesturing={isGesturing ? "true" : undefined}
      onPointerDown={(event) => start(event)}
    >
      {visible.map((annotation) => {
        const isEditingSelected = selected === annotation.id && canEdit;
        const isHighlighted = Boolean(highlightedId && highlightedId === annotation.id);
        const isSelected = isEditingSelected || isHighlighted;
        const strokeColor = annotation.color || color || "#087BFF";
        const isMovingThis = isGesturing && gesture.current?.id === annotation.id && gesture.current?.mode === "move";
        const penPath = annotation.kind === "pen" ? annotation.points
          .map((p) => `${((p.x - annotation.x) / Math.max(0.1, annotation.w)) * 100},${((p.y - annotation.y) / Math.max(0.1, annotation.h)) * 100}`).join(" ") : "";

        return (
          <div
            key={annotation.id}
            data-annotation
            data-annotation-id={annotation.id}
            className={`annotation annotation-${annotation.kind} ${isSelected ? "is-selected" : ""} ${
              isHighlighted ? "is-compare-highlighted" : ""
            } ${isMovingThis ? "is-moving" : ""}`}
            style={{
              left: `${annotation.x}%`,
              top: `${annotation.y}%`,
              width: `${annotation.w}%`,
              height: `${annotation.h}%`,
              pointerEvents: "none",
            }}
          >
            {/* Rectangle with 4-edge hit strips: border is draggable, center is 100% hollow and click-through */}
            {annotation.kind === "rectangle" && (
              <>
                <div
                  className="annotation-rectangle-box"
                  style={{
                    position: "absolute",
                    inset: 0,
                    border: `${isHighlighted ? "3px" : "2px"} solid ${strokeColor}`,
                    borderRadius: "10px",
                    boxSizing: "border-box",
                    pointerEvents: "none",
                    boxShadow: isHighlighted
                      ? `0 0 0 5px ${strokeColor}45, 0 8px 24px rgba(0, 0, 0, 0.2)`
                      : isSelected
                        ? `0 0 0 3.5px ${strokeColor}33, 0 4px 16px rgba(0, 0, 0, 0.1)`
                        : "0 1px 3px rgba(0, 0, 0, 0.05)",
                  }}
                />
                {canSelect && (
                  <>
                    <div
                      className="annotation-edge-hit"
                      data-annotation-target={annotation.id}
                      style={{ position: "absolute", top: -8, left: -8, right: -8, height: 16, cursor: "grab", pointerEvents: "auto" }}
                      onPointerDown={(event) => start(event, annotation, "move")}
                      onClick={(e) => handleItemClick(e, annotation)}
                    />
                    <div
                      className="annotation-edge-hit"
                      data-annotation-target={annotation.id}
                      style={{ position: "absolute", bottom: -8, left: -8, right: -8, height: 16, cursor: "grab", pointerEvents: "auto" }}
                      onPointerDown={(event) => start(event, annotation, "move")}
                      onClick={(e) => handleItemClick(e, annotation)}
                    />
                    <div
                      className="annotation-edge-hit"
                      data-annotation-target={annotation.id}
                      style={{ position: "absolute", top: -8, bottom: -8, left: -8, width: 16, cursor: "grab", pointerEvents: "auto" }}
                      onPointerDown={(event) => start(event, annotation, "move")}
                      onClick={(e) => handleItemClick(e, annotation)}
                    />
                    <div
                      className="annotation-edge-hit"
                      data-annotation-target={annotation.id}
                      style={{ position: "absolute", top: -8, bottom: -8, right: -8, width: 16, cursor: "grab", pointerEvents: "auto" }}
                      onPointerDown={(event) => start(event, annotation, "move")}
                      onClick={(e) => handleItemClick(e, annotation)}
                    />
                  </>
                )}
              </>
            )}

            {/* Circle with hollow SVG stroke hit tester: circular border is draggable, center is hollow */}
            {annotation.kind === "circle" && (
              <>
                <div
                  className="annotation-circle-box"
                  style={{
                    position: "absolute",
                    inset: 0,
                    border: `${isHighlighted ? "3px" : "2px"} solid ${strokeColor}`,
                    borderRadius: "50%",
                    boxSizing: "border-box",
                    pointerEvents: "none",
                    boxShadow: isHighlighted
                      ? `0 0 0 5px ${strokeColor}45, 0 8px 24px rgba(0, 0, 0, 0.2)`
                      : isSelected
                        ? `0 0 0 3.5px ${strokeColor}33, 0 4px 16px rgba(0, 0, 0, 0.1)`
                        : "0 1px 3px rgba(0, 0, 0, 0.05)",
                  }}
                />
                {canSelect && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style={{ position: "absolute", inset: -6, width: "calc(100% + 12px)", height: "calc(100% + 12px)", pointerEvents: "none", overflow: "visible" }}
                  >
                    <ellipse
                      cx="50"
                      cy="50"
                      rx="48"
                      ry="48"
                      fill="none"
                      stroke="transparent"
                      strokeWidth="16"
                      vectorEffect="non-scaling-stroke"
                      data-annotation-target={annotation.id}
                      style={{ pointerEvents: "stroke", cursor: "grab" }}
                      onPointerDown={(event) => start(event, annotation, "move")}
                      onClick={(e) => handleItemClick(e, annotation)}
                    />
                  </svg>
                )}
              </>
            )}

            {/* Arrow with interactive hit line along shaft and tip */}
            {annotation.kind === "arrow" && (
              <FigmaVectorArrow
                start={annotation.points[0] || { x: annotation.x, y: annotation.y }}
                end={annotation.points[annotation.points.length - 1] || { x: annotation.x + annotation.w, y: annotation.y + annotation.h }}
                box={annotation}
                layerW={layerSize.width}
                layerH={layerSize.height}
                isSelected={isSelected}
                color={strokeColor}
                canSelect={canSelect}
                annotationId={annotation.id}
                onPointerDown={(event) => start(event, annotation, "move")}
                onClick={(e) => handleItemClick(e, annotation)}
              />
            )}

            {/* Highlight */}
            {annotation.kind === "highlight" && (
              <div
                className="annotation-highlight-box"
                data-annotation-target={annotation.id}
                style={{
                  position: "absolute",
                  inset: 0,
                  backgroundColor: isHighlighted ? `${strokeColor}55` : `${strokeColor}33`,
                  border: isSelected ? `2px solid ${strokeColor}` : undefined,
                  borderRadius: "8px",
                  boxSizing: "border-box",
                  boxShadow: isHighlighted
                    ? `0 0 0 5px ${strokeColor}40, 0 6px 20px rgba(0, 0, 0, 0.16)`
                    : isSelected
                      ? `0 0 0 3px ${strokeColor}33`
                      : undefined,
                  pointerEvents: canSelect ? "auto" : "none",
                  cursor: "grab",
                }}
                onPointerDown={(event) => start(event, annotation, "move")}
                onClick={(e) => handleItemClick(e, annotation)}
              />
            )}

            {/* Pen with transparent hit stroke */}
            {annotation.kind === "pen" && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  pointerEvents: "none",
                  overflow: "visible",
                  filter: isHighlighted ? `drop-shadow(0 0 6px ${strokeColor})` : undefined,
                }}
              >
                <polyline
                  points={penPath}
                  stroke={strokeColor}
                  fill="none"
                  strokeWidth={isHighlighted ? "3.5" : "2.5"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {canSelect && (
                  <polyline
                    points={penPath}
                    stroke="transparent"
                    fill="none"
                    strokeWidth="22"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    data-annotation-target={annotation.id}
                    style={{ pointerEvents: "stroke", cursor: "grab" }}
                    onPointerDown={(event) => start(event, annotation, "move")}
                    onClick={(e) => handleItemClick(e, annotation)}
                  />
                )}
              </svg>
            )}

            {isEditingSelected && !isGesturing && (
              <>
                <CanvasToolbar annotation={annotation} layerRef={layer}>
                  <button
                    type="button"
                    className="annotation-action-btn annotation-comment-btn"
                    aria-label="Comment on selection"
                    title="Create comment linked to this markup"
                    onClick={() => {
                      const startPoint = annotation.points?.[0] || { x: annotation.x, y: annotation.y };
                      const pinX = Math.min(96, Math.max(4, annotation.kind === "arrow" ? startPoint.x : annotation.x + annotation.w / 2));
                      const pinY = Math.min(100, Math.max(0, annotation.kind === "arrow" ? startPoint.y : annotation.y));
                      const created = onComment(
                        { x: pinX, y: pinY },
                        {
                          x: annotation.x,
                          y: annotation.y,
                          w: annotation.w,
                          h: annotation.h,
                          kind: annotation.kind,
                          color: strokeColor,
                          points: annotation.points,
                        },
                        annotation.id
                      );
                      if (created) setSelected(null);
                    }}
                  >
                    <MessageSquare size={13} />
                    <span>Comment</span>
                  </button>
                  <button
                    type="button"
                    className="annotation-action-btn annotation-delete-btn"
                    aria-label="Delete markup"
                    title="Delete this markup (Delete / Backspace)"
                    onClick={() => {
                      editAnnotations("Deleted markup", (items) => items.filter((item) => item.id !== annotation.id));
                      setSelected(null);
                    }}
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>

                  <span className="annotation-actions-divider" />

                  {/* Quick Color Swatches */}
                  <div className="annotation-action-colors">
                    {MARKUP_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={`Change color to ${c.label}`}
                        aria-label={c.label}
                        className={`annotation-color-btn ${strokeColor === c.value ? "is-active" : ""}`}
                        style={{ backgroundColor: c.value }}
                        onClick={() => {
                          editAnnotations("Changed markup color", (items) =>
                            items.map((it) => (it.id === annotation.id ? { ...it, color: c.value } : it))
                          );
                          onColorChange?.(c.value);
                        }}
                      />
                    ))}
                  </div>
                </CanvasToolbar>
                {canSelect && layer.current && createPortal(<div data-canvas-controls className="annotation-selection-controls" style={{ left: `${annotation.x}%`, top: `${annotation.y}%`, width: `${annotation.w}%`, height: `${annotation.h}%` }}>
                {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      className={`resize-handle handle-${corner}`}
                      style={{ borderColor: strokeColor }}
                      aria-label={`Resize markup ${corner}`}
                      onPointerDown={(event) => start(event, annotation, corner)}
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => {
                        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                        event.preventDefault();
                        const step = event.shiftKey ? 10 : 1;
                        editAnnotations("Resized markup", (items) => items.map((item) => {
                          if (item.id !== annotation.id) return item;
                          const resized = resizeIssueArea(item, item, corner, (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0) / layerSize.width * 100, (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0) / layerSize.height * 100, layerSize.width, layerSize.height);
                          return { ...item, ...resized.area };
                        }));
                      }}
                    />
                  ))}
                </div>, layer.current)}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
});

