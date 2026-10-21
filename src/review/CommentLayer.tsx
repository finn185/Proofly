import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { Send, X, CornerDownLeft, Crop, Crosshair, Paperclip, Loader2, AtSign, Smile } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { FigmaPin, FigmaDraftPin } from "./FigmaPin";
import { PARTICIPANTS } from "./mockData";
import type { Issue, IssueArea, CommentAttachment, ElementContext, Participant } from "./types";
import {
  applyMentionReplacement,
  buildMentionUsers,
  detectActiveMention,
  type ActiveMentionQuery,
} from "./mentions";
import { uploadImage } from "@/lib/upload";
import { resizeIssueArea, type Corner } from "./geometry";
import { IssueQuickActions } from "./IssueActions";
import { FigmaVectorArrow } from "./AnnotationLayer";
import { useDocumentHeight, useLegacyDocumentHeight, projectPoint, projectArea, type DocumentPoint } from "./documentCoordinates";
import { useReviewSurfaceScale } from "./ReviewSurface";
import { publishActiveLiveDrag, type LiveDragState } from "./collaboration";
import { normalizeReviewPath } from "./previewSession";

type ItemDragMode = "pin" | "area" | Corner;

export type CommentDraft = {
  documentHeight?: number;
  annotationId?: string;
  x: number;
  y: number;
  text: string;
  viewportWidth: number;
  area?: IssueArea;
  elementContext?: ElementContext;
  attachments?: CommentAttachment[];
};

type DragBox = { x: number; y: number; w: number; h: number };

export const CommentLayer = memo(function CommentLayer({
  placing,
  drawing = false,
  passthrough = false,
  issues: storedIssues,
  selectedId,
  hoveredId,
  draft: storedDraft,
  onPlace: savePlace,
  onSelect,
  onOpenIssue,
  onHover,
  onMoveIssue: saveMoveIssue,
  onDeleteIssue,
  onEditIssue,
  onResolveIssue,
  pagePath,
  onDraftChange,
  onDraftMove: saveDraftMove,
  onDraftCancel,
  onDraftDismiss,
  onDraftSubmit,
  participants,
  authorName,
  authorAvatar,
}: {
  placing: boolean;
  drawing?: boolean;
  passthrough?: boolean;
  issues: Issue[];
  selectedId: string | null;
  hoveredId?: string | null;
  draft?: CommentDraft;
  onPlace: (point: DocumentPoint & { area?: IssueArea }) => void;
  onSelect: (id: string | null) => void;
  onOpenIssue: (id: string) => void;
  onHover?: (id: string | null) => void;
  onMoveIssue?: (issueId: string, point: DocumentPoint, area?: IssueArea) => void;
  onDeleteIssue?: (id: string) => void;
  onEditIssue?: (id: string) => void;
  onResolveIssue?: (id: string, done: boolean) => void;
  pagePath?: string;
  onDraftChange?: (text: string, attachments?: CommentAttachment[]) => void;
  onDraftMove?: (point: DocumentPoint) => void;
  onDraftCancel?: () => void;
  onDraftDismiss?: () => void;
  onDraftSubmit?: (textOverride?: string, attachmentsOverride?: CommentAttachment[]) => void;
  participants?: Participant[];
  authorName?: string;
  authorAvatar?: string;
}) {
  const documentHeight = useDocumentHeight();
  const legacyHeight = useLegacyDocumentHeight();
  const issues = useMemo(
    () =>
      storedIssues.map((issue) => ({
        ...issue,
        anchor: issue.anchor
          ? projectPoint({ ...issue.anchor, documentHeight: issue.anchor.documentHeight ?? legacyHeight }, documentHeight)
          : undefined,
        area: issue.area
          ? projectArea(issue.area, issue.anchor?.documentHeight ?? legacyHeight, documentHeight)
          : undefined,
      })),
    [storedIssues, documentHeight, legacyHeight]
  );
  const draft = useMemo(
    () =>
      storedDraft
        ? {
            ...projectPoint({ ...storedDraft, documentHeight: storedDraft.documentHeight ?? legacyHeight }, documentHeight),
            area: storedDraft.area
              ? projectArea(storedDraft.area, storedDraft.documentHeight ?? legacyHeight, documentHeight)
              : undefined,
          }
        : undefined,
    [storedDraft, documentHeight, legacyHeight]
  );
  const onPlace = useCallback((point: DocumentPoint & { area?: IssueArea }) => savePlace({ ...point, documentHeight }), [savePlace, documentHeight]);
  const onDraftMove = useCallback((point: DocumentPoint) => saveDraftMove?.({ ...point, documentHeight }), [saveDraftMove, documentHeight]);
  const moveIssue = useCallback((id: string, point: DocumentPoint, area?: IssueArea) => saveMoveIssue?.(id, { ...point, documentHeight }, area), [saveMoveIssue, documentHeight]);
  const onMoveIssue = saveMoveIssue ? moveIssue : undefined;
  const containerRef = useRef<HTMLDivElement>(null);
  const displayScale = useReviewSurfaceScale();
  const [layerSize, setLayerSize] = useState({ width: 1000, height: 700 });
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver(([entry]) => setLayerSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Drag-to-select area state
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  const [dragBox, setDragBox] = useState<DragBox | null>(null);
  const selectionBounds = useRef<DOMRect | null>(null);
  const selectionBox = useRef<DragBox | null>(null);
  const selectionFrame = useRef<number | null>(null);
  const selectionPointer = useRef<number | null>(null);

  function cancelSelection() {
    if (selectionFrame.current !== null) cancelAnimationFrame(selectionFrame.current);
    selectionFrame.current = null;
    selectionBox.current = null;
    selectionBounds.current = null;
    dragOrigin.current = null;
    const pointer = selectionPointer.current;
    selectionPointer.current = null;
    if (pointer !== null && containerRef.current?.hasPointerCapture(pointer)) containerRef.current.releasePointerCapture(pointer);
    setDragBox(null);
  }

  function getPercentCoords(event: PointerEvent<HTMLDivElement>) {
    const rect = selectionBounds.current ?? containerRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100)),
    };
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!placing || event.button !== 0) return;
    if (event.target !== event.currentTarget) return;
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }

    selectionBounds.current = containerRef.current!.getBoundingClientRect();
    selectionPointer.current = event.pointerId;
    const coords = getPercentCoords(event);
    dragOrigin.current = coords;
    selectionBox.current = null;
    setDragBox(null);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragOrigin.current) return;
    const current = getPercentCoords(event);
    const bounds = selectionBounds.current;

    let w = Math.abs(current.x - dragOrigin.current.x);
    let h = Math.abs(current.y - dragOrigin.current.y);

    if (event.shiftKey && bounds && bounds.width > 0 && bounds.height > 0) {
      // Constrain to 1:1 square in pixel space when holding Shift
      const dxPx = (w / 100) * bounds.width;
      const dyPx = (h / 100) * bounds.height;
      const sizePx = Math.max(dxPx, dyPx);
      w = (sizePx / bounds.width) * 100;
      h = (sizePx / bounds.height) * 100;
    }

    const minX = current.x < dragOrigin.current.x ? Math.max(0, dragOrigin.current.x - w) : dragOrigin.current.x;
    const minY = current.y < dragOrigin.current.y ? Math.max(0, dragOrigin.current.y - h) : dragOrigin.current.y;

    if (bounds && (w * bounds.width / 100 > 6 || h * bounds.height / 100 > 6)) {
      selectionBox.current = { x: minX, y: minY, w: Math.min(w, 100 - minX), h: Math.min(h, 100 - minY) };
    } else {
      selectionBox.current = null;
    }
    if (selectionFrame.current === null) {
      selectionFrame.current = requestAnimationFrame(() => {
        selectionFrame.current = null;
        setDragBox(selectionBox.current);
      });
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!dragOrigin.current) return;
    const origin = dragOrigin.current;
    handlePointerMove(event);
    const finalBox = selectionBox.current;
    const bounds = selectionBounds.current;
    cancelSelection();

    if (containerRef.current?.hasPointerCapture(event.pointerId)) {
      containerRef.current.releasePointerCapture(event.pointerId);
    }

    if (finalBox && bounds && finalBox.w * bounds.width / 100 >= 6 && finalBox.h * bounds.height / 100 >= 6) {
      // User dragged a selection box area!
      onPlace({
        x: Math.min(96, finalBox.x + finalBox.w),
        y: finalBox.y,
        area: {
          x: finalBox.x,
          y: finalBox.y,
          w: finalBox.w,
          h: finalBox.h,
          kind: "rectangle",
          color: "#087BFF",
        },
      });
      setDragBox(null);
    } else {
      // Single click -> drop pin at point
      onPlace({
        x: Math.max(0.5, Math.min(99.5, origin.x)),
        y: Math.max(0, Math.min(100, origin.y)),
      });
      setDragBox(null);
    }
  }

  // Transient drag updates stay local; commit to App only after pointerup.
  const [activeDrag, setActiveDrag] = useState<{
    id: string;
    type: ItemDragMode;
    anchorX: number;
    anchorY: number;
    area?: IssueArea;
  } | null>(null);

  const dragRaf = useRef<number | null>(null);
  const itemDragCleanup = useRef<(() => void) | null>(null);
  const suppressClick = useRef<string | null>(null);
  const draggedIssueId = useRef<string | null>(null);
  const pendingCoords = useRef<{
    id: string;
    anchorX: number;
    anchorY: number;
    area?: IssueArea;
  } | null>(null);

  useEffect(() => () => {
    itemDragCleanup.current?.();
    if (dragRaf.current !== null) cancelAnimationFrame(dragRaf.current);
    if (selectionFrame.current !== null) cancelAnimationFrame(selectionFrame.current);
  }, []);

  // Ensure DOM styles stay strictly synchronized with `issues` whenever not actively dragging
  useLayoutEffect(() => {
    if (activeDrag !== null) return;
    for (const issue of issues) {
      if (issue.anchor) {
        const pinNode = document.getElementById(`figma-pin-${issue.id}`);
        if (pinNode) {
          pinNode.style.left = `${issue.anchor.x}%`;
          pinNode.style.top = `${issue.anchor.y}%`;
        }
      }
      if (issue.area && issue.area.kind !== "arrow" && issue.area.kind !== "pen") {
        const areaNode = document.getElementById(`figma-area-${issue.id}`);
        if (areaNode) {
          areaNode.style.left = `${issue.area.x}%`;
          areaNode.style.top = `${issue.area.y}%`;
          areaNode.style.width = `${issue.area.w}%`;
          areaNode.style.height = `${issue.area.h}%`;
        }
      }
    }
  }, [issues, activeDrag]);

  // Apply live remote drag updates in real time
  useEffect(() => {
    function onRemoteDrag(event: Event) {
      if (draggedIssueId.current) return;
      const drag = (event as CustomEvent<LiveDragState | null>).detail;
      if (!drag) {
        setActiveDrag(null);
        return;
      }
      const pinNode = document.getElementById(`figma-pin-${drag.id}`);
      if (pinNode) {
        pinNode.style.left = `${drag.anchorX}%`;
        pinNode.style.top = `${drag.anchorY}%`;
      }
      if (drag.area && drag.area.kind !== "arrow" && drag.area.kind !== "pen") {
        const areaNode = document.getElementById(`figma-area-${drag.id}`);
        if (areaNode) {
          areaNode.style.left = `${drag.area.x}%`;
          areaNode.style.top = `${drag.area.y}%`;
          areaNode.style.width = `${drag.area.w}%`;
          areaNode.style.height = `${drag.area.h}%`;
        }
      } else if (drag.area && (drag.area.kind === "arrow" || drag.area.kind === "pen")) {
        setActiveDrag({
          id: drag.id,
          type: (drag.type as ItemDragMode) || "area",
          anchorX: drag.anchorX,
          anchorY: drag.anchorY,
          area: drag.area,
        });
      }
    }
    window.addEventListener("proofly-live-drag", onRemoteDrag);
    return () => window.removeEventListener("proofly-live-drag", onRemoteDrag);
  }, []);

  useEffect(() => {
    function abortItemDrag() {
      cancelSelection();
      itemDragCleanup.current?.();
      pendingCoords.current = null;
      setActiveDrag(null);
    }
    abortItemDrag();
    window.addEventListener("blur", abortItemDrag);
    return () => { window.removeEventListener("blur", abortItemDrag); itemDragCleanup.current?.(); };
  }, [pagePath, displayScale, Boolean(saveMoveIssue)]);

  useEscapeDismiss(true, () => {
    if (!dragOrigin.current && !itemDragCleanup.current) return false;
    suppressClick.current = draggedIssueId.current;
    cancelSelection();
    itemDragCleanup.current?.();
    pendingCoords.current = null;
    setActiveDrag(null);
  }, ESCAPE_PRIORITY.gesture);

  useEffect(() => { if (!placing) cancelSelection(); }, [placing]);

  const selectPin = useCallback((id: string) => {
    if (suppressClick.current === id) {
      suppressClick.current = null;
      return;
    }
    onSelect(id);
  }, [onSelect]);

  const handleHover = useCallback((id: string | null) => {
    if (draggedIssueId.current || dragOrigin.current) return;
    onHover?.(id);
  }, [onHover]);

  const startItemDrag = useCallback((
    e: PointerEvent<HTMLElement>,
    issue: Issue,
    type: ItemDragMode
  ) => {
    if (e.button !== 0 || !onMoveIssue) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    itemDragCleanup.current?.();
    suppressClick.current = null;
    draggedIssueId.current = issue.id;

    const targetElement = e.currentTarget as HTMLElement | null;
    const pointerId = e.pointerId;
    try {
      targetElement?.setPointerCapture?.(pointerId);
    } catch {
      // ignore
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const initialAnchor = { x: issue.anchor?.x ?? 0, y: issue.anchor?.y ?? 0 };
    const initialArea = issue.area ? { ...issue.area } : undefined;
    const rectWidth = rect.width;
    const rectHeight = rect.height;
    const isVector = initialArea?.kind === "arrow" || initialArea?.kind === "pen";

    const pinNode = document.getElementById(`figma-pin-${issue.id}`);
    const areaNode = !isVector && initialArea ? document.getElementById(`figma-area-${issue.id}`) : null;

    let hasMoved = false;
    let lastLiveBroadcastAt = 0;

    // Set initial drag state once on pointerdown
    setActiveDrag({
      id: issue.id,
      type,
      anchorX: initialAnchor.x,
      anchorY: initialAnchor.y,
      area: initialArea,
    });

    function onPointerMove(moveEvent: globalThis.PointerEvent) {
      if (moveEvent.pointerId !== e.pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      if (!hasMoved && Math.hypot(dx, dy) >= 2) {
        hasMoved = true;
      }

      if (!hasMoved) return;

      const dxPct = (dx / rectWidth) * 100;
      const dyPct = (dy / rectHeight) * 100;

      let newAnchorX = Math.max(1, Math.min(99, (initialAnchor.x + dxPct)));
      let newAnchorY = Math.max(0, Math.min(100, (initialAnchor.y + dyPct)));

      let newArea: IssueArea | undefined = undefined;
      if (initialArea && type !== "pin" && type !== "area") {
        const resized = resizeIssueArea(initialArea, initialAnchor, type, dxPct, dyPct, rectWidth, rectHeight, moveEvent.shiftKey);
        newArea = resized.area; newAnchorX = resized.anchor.x; newAnchorY = resized.anchor.y;
      } else if (initialArea) {
        const newAreaX = Math.max(0, Math.min(100 - initialArea.w, (initialArea.x + dxPct)));
        const newAreaY = Math.max(0, Math.min(100 - initialArea.h, (initialArea.y + dyPct)));
        newArea = { ...initialArea, x: newAreaX, y: newAreaY, points: initialArea.points?.map((point) => ({ x: point.x + newAreaX - initialArea.x, y: point.y + newAreaY - initialArea.y })) };
        newAnchorX = Math.max(1, Math.min(99, initialAnchor.x + newAreaX - initialArea.x));
        newAnchorY = Math.max(0, Math.min(100, initialAnchor.y + newAreaY - initialArea.y));
      }

      pendingCoords.current = {
        id: issue.id,
        anchorX: newAnchorX,
        anchorY: newAnchorY,
        area: newArea,
      };

      if (dragRaf.current === null) {
        dragRaf.current = requestAnimationFrame(() => {
          dragRaf.current = null;
          const coords = pendingCoords.current;
          if (!coords) return;

          // Direct DOM style update for 0-re-render 60fps dragging
          const activePinNode = pinNode ?? document.getElementById(`figma-pin-${issue.id}`);
          if (activePinNode) {
            activePinNode.style.left = `${coords.anchorX}%`;
            activePinNode.style.top = `${coords.anchorY}%`;
          }
          const activeAreaNode = areaNode ?? (!isVector && coords.area ? document.getElementById(`figma-area-${issue.id}`) : null);
          if (activeAreaNode && coords.area) {
            activeAreaNode.style.left = `${coords.area.x}%`;
            activeAreaNode.style.top = `${coords.area.y}%`;
            activeAreaNode.style.width = `${coords.area.w}%`;
            activeAreaNode.style.height = `${coords.area.h}%`;
          }

          // Only trigger React state update during move if vector SVG paths need recalculation
          if (isVector) {
            setActiveDrag({
              id: coords.id,
              type,
              anchorX: coords.anchorX,
              anchorY: coords.anchorY,
              area: coords.area,
            });
          }

          const now = performance.now();
          if (now - lastLiveBroadcastAt >= 45) {
            lastLiveBroadcastAt = now;
            publishActiveLiveDrag({
              id: coords.id,
              type,
              anchorX: coords.anchorX,
              anchorY: coords.anchorY,
              area: coords.area,
            });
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
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      if (dragRaf.current !== null) {
        cancelAnimationFrame(dragRaf.current);
        dragRaf.current = null;
      }
      if (hasMoved) {
        publishActiveLiveDrag(null);
      }
      draggedIssueId.current = null;
      itemDragCleanup.current = null;
    }

    function onPointerUp(event: globalThis.PointerEvent) {
      if (event.pointerId !== e.pointerId) return;
      if (event.type !== "pointercancel") onPointerMove(event);
      cleanup();

      const final = pendingCoords.current;
      pendingCoords.current = null;

      if (hasMoved) suppressClick.current = issue.id;
      if (event.type !== "pointercancel" && hasMoved && final) {
        onMoveIssue?.(
          final.id,
          { x: final.anchorX, y: final.anchorY },
          final.area
        );
      }
      setActiveDrag(null);
    }

    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp, { passive: false });
    window.addEventListener("pointercancel", onPointerUp, { passive: false });
    itemDragCleanup.current = cleanup;
  }, [onMoveIssue]);

  function quickActions(issue: Issue) {
    if (!onMoveIssue) return null;
    return <IssueQuickActions issue={issue} onEdit={() => onEditIssue?.(issue.id)} onDelete={() => onDeleteIssue?.(issue.id)} onResolve={() => onResolveIssue?.(issue.id, issue.status !== "done")} />;
  }

  function resizeHandles(issue: Issue) {
    if (selectedId !== issue.id || !onMoveIssue || !issue.area) return null;
    return (["nw", "ne", "sw", "se"] as const).map((corner) => <button key={corner} type="button" className={`figma-area-handle handle-${corner}`} style={{ pointerEvents: "auto" }} aria-label={`Resize comment region ${issue.code} ${corner}`} onPointerDown={(event) => startItemDrag(event, issue, corner)} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault(); const rect = containerRef.current?.getBoundingClientRect(); if (!rect || !issue.anchor) return;
      const step = event.shiftKey ? 10 : 1;
      const result = resizeIssueArea(issue.area!, issue.anchor, corner, (event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0) * displayScale / rect.width * 100, (event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0) * displayScale / rect.height * 100, rect.width / displayScale, rect.height / displayScale);
      onMoveIssue?.(issue.id, result.anchor, result.area);
    }} />);
  }

  const startDraftDrag = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !draft || !saveDraftMove) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    itemDragCleanup.current?.();

    const targetElement = e.currentTarget as HTMLElement | null;
    const pointerId = e.pointerId;
    try {
      targetElement?.setPointerCapture?.(pointerId);
    } catch {
      // ignore
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const initialX = draft.x;
    const initialY = draft.y;
    let latest = { x: initialX, y: initialY };
    let hasMoved = false;

    function onMove(moveEvent: globalThis.PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!hasMoved && Math.hypot(dx, dy) >= 2) {
        hasMoved = true;
      }
      if (!hasMoved) return;
      const nextX = Math.max(0.5, Math.min(99.5, initialX + (dx / rect!.width) * 100));
      const nextY = Math.max(0, Math.min(100, initialY + (dy / rect!.height) * 100));
      latest = { x: nextX, y: nextY };
      if (targetElement) {
        targetElement.style.left = `${nextX}%`;
        targetElement.style.top = `${nextY}%`;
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
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      itemDragCleanup.current = null;
    }

    function onUp(upEvent: globalThis.PointerEvent) {
      if (upEvent.pointerId !== pointerId) return;
      if (upEvent.type !== "pointercancel") onMove(upEvent);
      cleanup();
      if (upEvent.type !== "pointercancel" && hasMoved) {
        onDraftMove(latest);
      }
    }

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp, { passive: false });
    window.addEventListener("pointercancel", onUp, { passive: false });
    itemDragCleanup.current = cleanup;
  }, [draft, saveDraftMove, onDraftMove]);

  return (
    <div
      ref={containerRef}
      className={`comment-layer ${placing ? "is-placing" : ""} ${drawing ? "is-markup" : ""} ${passthrough ? "is-passthrough" : ""} ${selectedId ? "has-selection" : ""} ${!onMoveIssue ? "is-readonly" : ""}`}
      aria-label="Comment pins and annotations"
      data-review-gesturing={activeDrag !== null || dragBox !== null ? "true" : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={cancelSelection}
    >
      {/* Live Dragging Selection Box */}
      {dragBox && (
        <div
          className="figma-drag-selection-box"
          style={{
            left: `${dragBox.x}%`,
            top: `${dragBox.y}%`,
            width: `${dragBox.w}%`,
            height: `${dragBox.h}%`,
          }}
        />
      )}

      {/* Draft Area Box if current comment has an area (never over arrows, pen strokes, or DOM element selections) */}
      {draft?.area && !draft.elementContext && draft.area.kind !== "arrow" && draft.area.kind !== "pen" && (
        <div
          className="figma-draft-area"
          style={{
            left: `${draft.area.x}%`,
            top: `${draft.area.y}%`,
            width: `${draft.area.w}%`,
            height: `${draft.area.h}%`,
            borderRadius: draft.area.kind === "circle" ? "50%" : "10px",
          }}
        />
      )}

      {/* Linked Areas for Existing Issues (never over arrows or pen strokes) */}
      {issues.filter((issue) => issue.area?.kind === "arrow" || issue.area?.kind === "pen").map((issue) => {
        const area = activeDrag?.id === issue.id && activeDrag.area ? activeDrag.area : issue.area!;
        const points = area.points?.length ? area.points : [{ x: area.x, y: area.y }, { x: area.x + area.w, y: area.y + area.h }];
        const color = (area.color && area.color !== "#8b5cf6") ? area.color : "#087BFF";
        const path = points.map((point) => `${(point.x - area.x) / Math.max(.1, area.w) * 100},${(point.y - area.y) / Math.max(.1, area.h) * 100}`).join(" ");
        return <div key={`vector-${issue.id}`} className={`figma-linked-vector ${selectedId === issue.id ? "is-selected" : ""}`} style={{ position: "absolute", left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%`, pointerEvents: "none" }}>
          {area.kind === "arrow" ? <FigmaVectorArrow start={points[0]} end={points[points.length - 1]} box={area} layerW={layerSize.width} layerH={layerSize.height} isSelected={selectedId === issue.id} color={color} canSelect onPointerDown={(event) => startItemDrag(event as PointerEvent<HTMLElement>, issue, "area")} onClick={(event) => { event.stopPropagation(); selectPin(issue.id); }} /> : <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="linked-pen-svg"><polyline points={path} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" /><polyline points={path} fill="none" stroke="transparent" strokeWidth="18" vectorEffect="non-scaling-stroke" style={{ pointerEvents: "stroke", cursor: onMoveIssue ? "grab" : "pointer" }} onPointerDown={(event) => startItemDrag(event as unknown as PointerEvent<HTMLElement>, issue, "area")} onClick={(event) => { event.stopPropagation(); selectPin(issue.id); }} /></svg>}
          {resizeHandles(issue)}
        </div>;
      })}
      {issues
        .filter((issue) => issue.area && issue.area.kind !== "arrow" && issue.area.kind !== "pen" && !issue.elementContext && !issue.clientDeviceInfo?.elementContext)
        .map((issue) => {
          const isSelected = selectedId === issue.id;
          const isHovered = hoveredId === issue.id;
          const isAreaDragged = activeDrag?.id === issue.id && activeDrag.area;
          const area = isAreaDragged ? activeDrag.area! : issue.area!;

          return (
            <div
              key={`area-${issue.id}`}
              id={`figma-area-${issue.id}`}
              className={`figma-linked-area ${isSelected ? "is-selected" : ""} ${
                isHovered ? "is-hovered" : ""
              } ${isAreaDragged ? "is-dragging" : ""}`}
              style={{
                left: `${area.x}%`,
                top: `${area.y}%`,
                width: `${area.w}%`,
                height: `${area.h}%`,
                borderRadius: area.kind === "circle" ? "50%" : "10px",
                borderColor: (area.color && area.color !== "#8b5cf6") ? area.color : "#087BFF",
                pointerEvents: "none",
              }}
              onMouseEnter={() => handleHover(issue.id)}
              onMouseLeave={() => handleHover(null)}
              title={`Feedback ${issue.code}: ${issue.title} (Drag border to move)`}
            >
              {/* 4 border hit strips: border is draggable, center is hollow */}
              <div
                className="figma-area-edge-hit"
                style={{ position: "absolute", top: -8, left: -8, right: -8, height: 16, cursor: "grab", pointerEvents: "auto" }}
                onPointerDown={(e) => startItemDrag(e, issue, "area")}
                onClick={() => selectPin(issue.id)}
              />
              <div
                className="figma-area-edge-hit"
                style={{ position: "absolute", bottom: -8, left: -8, right: -8, height: 16, cursor: "grab", pointerEvents: "auto" }}
                onPointerDown={(e) => startItemDrag(e, issue, "area")}
                onClick={() => selectPin(issue.id)}
              />
              <div
                className="figma-area-edge-hit"
                style={{ position: "absolute", top: -8, bottom: -8, left: -8, width: 16, cursor: "grab", pointerEvents: "auto" }}
                onPointerDown={(e) => startItemDrag(e, issue, "area")}
                onClick={() => selectPin(issue.id)}
              />
              <div
                className="figma-area-edge-hit"
                style={{ position: "absolute", top: -8, bottom: -8, right: -8, width: 16, cursor: "grab", pointerEvents: "auto" }}
                onPointerDown={(e) => startItemDrag(e, issue, "area")}
                onClick={() => selectPin(issue.id)}
              />

              {(isSelected || isHovered) && (
                <span
                  className={`figma-linked-area-tag ${area.y < 3.5 ? "tag-below" : ""}`}
                  style={{ pointerEvents: "auto", cursor: "grab" }}
                  onPointerDown={(e) => startItemDrag(e, issue, "area")}
                  onClick={() => selectPin(issue.id)}
                >
                  <span className="font-bold">{issue.code}</span>
                  {(issue.elementContext?.tagName || issue.clientDeviceInfo?.elementContext?.tagName) && (
                    <code className="px-1 py-0.2 rounded bg-white/20 text-[10px] font-mono">
                      &lt;{issue.elementContext?.tagName || issue.clientDeviceInfo?.elementContext?.tagName}&gt;
                    </code>
                  )}
                  <span className="truncate max-w-[120px]">{issue.title}</span>
                  {isSelected && quickActions(issue)}
                </span>
              )}
              {resizeHandles(issue)}
            </div>
          );
        })}

      {/* Draft Pin & its Floating Popover Composer */}
      {draft && (
        <>
          <FigmaDraftPin
            x={draft.x}
            y={draft.y}
            authorName={authorName}
            authorAvatar={authorAvatar}
            onPointerDown={saveDraftMove ? startDraftDrag : undefined}
          />
          {pagePath && onDraftChange && onDraftCancel && onDraftDismiss && onDraftSubmit && (
            <CommentComposer
              draft={draft}
              layerRef={containerRef}
              pagePath={pagePath}
              onChange={onDraftChange}
              onCancel={onDraftCancel}
              onDismiss={onDraftDismiss}
              onSubmit={onDraftSubmit}
              participants={participants}
              issues={issues}
              authorName={authorName}
              authorAvatar={authorAvatar}
            />
          )}
        </>
      )}

      {/* Existing Anchored Issue Pins */}
      {issues
        .filter((issue) => issue.anchor)
        .map((issue) => {
          const isPinDragged = activeDrag?.id === issue.id;
          const anchor = isPinDragged
            ? { x: activeDrag.anchorX, y: activeDrag.anchorY, viewportWidth: issue.anchor?.viewportWidth ?? 1440 }
            : issue.anchor;

          return (
              <CommentPin
              key={issue.id}
              issue={isPinDragged ? { ...issue, anchor } : issue}
              isSelected={selectedId === issue.id}
              isDragging={isPinDragged}
              onHover={handleHover}
              onStartDrag={startItemDrag}
              onSelect={selectPin}
              onOpenIssue={onOpenIssue}
              actions={selectedId === issue.id && (!issue.area || issue.area.kind === "arrow" || issue.area.kind === "pen") ? quickActions(issue) : undefined}
            />
          );
        })}
    </div>
  );
});

const CommentPin = memo(function CommentPin({ issue, isSelected, isDragging, onHover, onStartDrag, onSelect, onOpenIssue, actions }: {
  issue: Issue;
  isSelected: boolean;
  isDragging: boolean;
  onHover?: (id: string | null) => void;
  onStartDrag: (event: PointerEvent<HTMLElement>, issue: Issue, type: ItemDragMode) => void;
  onSelect: (id: string) => void;
  onOpenIssue: (id: string) => void;
  actions?: React.ReactNode;
}) {
  return <FigmaPin issue={issue} isSelected={isSelected} isDragging={isDragging} onHover={onHover} actions={actions} onOpen={() => onOpenIssue(issue.id)}
    onPointerDown={(event) => onStartDrag(event, issue, "pin")}
    onClick={(event) => { event.stopPropagation(); onSelect(issue.id); }} />;
});

export function CommentComposer({
  draft,
  layerRef,
  pagePath,
  onChange,
  onCancel,
  onDismiss,
  onSubmit,
  participants,
  issues,
  authorName,
  authorAvatar,
}: {
  draft: CommentDraft;
  layerRef: RefObject<HTMLDivElement>;
  pagePath: string;
  onChange: (text: string, attachments?: CommentAttachment[]) => void;
  onCancel: () => void;
  onDismiss: () => void;
  onSubmit: (textOverride?: string, attachmentsOverride?: CommentAttachment[]) => void;
  participants?: Participant[];
  issues?: Issue[];
  authorName?: string;
  authorAvatar?: string;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lan = PARTICIPANTS.find((p) => p.name === "Lan");
  const displayAvatar = authorAvatar || lan?.avatar;
  const displayInitial = (authorName || "Lan").slice(0, 1).toUpperCase();
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 760px)").matches);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [localText, setLocalText] = useState(draft.text);
  const [picker, setPicker] = useState<"mention" | "emoji" | null>(null);
  const [activeMention, setActiveMention] = useState<ActiveMentionQuery | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const syncTimerRef = useRef<number | null>(null);

  const attachments = draft.attachments || [];
  const mentionUsers = useMemo(
    () => buildMentionUsers({ participants, issues }),
    [participants, issues]
  );
  const filteredMentions = useMemo(() => {
    const q = activeMention?.query.trim().toLowerCase() || "";
    if (!q) return mentionUsers;
    return mentionUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.role && u.role.toLowerCase().includes(q))
    );
  }, [mentionUsers, activeMention]);

  useEffect(() => {
    setLocalText((prev) => (prev && !draft.text ? prev : draft.text));
    setActiveMention(null);
    requestAnimationFrame(() => input.current?.focus());
  }, [draft.x, draft.y, draft.annotationId, draft.elementContext?.selector]);

  useEffect(() => () => {
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
  }, []);

  function handleTextChange(nextText: string, caret?: number) {
    setLocalText(nextText);
    if (typeof caret === "number") {
      const detected = detectActiveMention(nextText, caret);
      setActiveMention(detected);
      setMentionIndex(0);
    } else {
      setActiveMention(null);
    }
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      onChange(nextText, attachments);
    }, 150);
  }

  function insertTextAtCursor(snippet: string) {
    const start = input.current?.selectionStart ?? localText.length;
    const end = input.current?.selectionEnd ?? start;
    const nextText = localText.slice(0, start) + snippet + localText.slice(end);
    const nextCaret = start + snippet.length;
    handleTextChange(nextText);
    setPicker(null);
    setActiveMention(null);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function selectMentionUser(name: string) {
    if (activeMention) {
      const { nextText, nextCaret } = applyMentionReplacement(localText, activeMention, name);
      handleTextChange(nextText);
      setActiveMention(null);
      setPicker(null);
      requestAnimationFrame(() => {
        input.current?.focus();
        input.current?.setSelectionRange(nextCaret, nextCaret);
      });
    } else {
      insertTextAtCursor(`@${name} `);
    }
  }

  function flushDraftAndDismiss() {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
      onChange(localText, attachments);
    }
    onDismiss();
  }

  useEscapeDismiss(true, flushDraftAndDismiss, ESCAPE_PRIORITY.composer);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 760px)");
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const isRightSide = draft.x > 56;
  const isBottomSide = draft.y > 62;
  const isTopSide = draft.y < 12;

  const [position, setPosition] = useState({ left: 12, top: 100, width: 340, maxHeight: window.innerHeight - 180 });
  const form = useRef<HTMLFormElement>(null);
  const updatePosition = useCallback(() => {
    const bounds = layerRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const canvas = layerRef.current?.closest('[data-demo-scroll]')?.getBoundingClientRect();
    const width = Math.min(340, window.innerWidth - 24, canvas ? canvas.width - 24 : 340);
    const maxHeight = Math.max(80, window.innerHeight - (compact ? 120 + Math.max(80, canvas?.top ?? 80) + 12 : 92));
    const height = Math.min(form.current?.offsetHeight ?? 210, maxHeight);
    const x = bounds.left + draft.x / 100 * bounds.width;
    const y = bounds.top + draft.y / 100 * bounds.height;
    const left = compact ? 12 : Math.max((canvas?.left ?? 0) + 12, Math.min((canvas?.right ?? window.innerWidth) - width - 12, isRightSide ? x - width - 18 : x + 48));
    const top = compact ? Math.max((canvas?.top ?? 80) + 12, window.innerHeight - height - 120) : Math.max(80, Math.min(window.innerHeight - height - 12, isBottomSide ? y - height + 32 : y - 34));
    setPosition((previous) => previous.left === left && previous.top === top && previous.width === width && previous.maxHeight === maxHeight ? previous : { left, top, width, maxHeight });
  }, [layerRef, draft.x, draft.y, compact, isRightSide, isBottomSide]);
  // Panel changes alter the screen transform without changing logical document size.
  useLayoutEffect(updatePosition, [updatePosition]);
  useEffect(() => {
    let frame = 0;
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(updatePosition); };
    const observer = new ResizeObserver(schedule);
    if (form.current) observer.observe(form.current);
    if (layerRef.current) { observer.observe(layerRef.current); const canvas = layerRef.current.closest('[data-demo-scroll]'); if (canvas) observer.observe(canvas); }
    window.addEventListener('scroll', schedule, true); window.addEventListener('resize', schedule);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule, true); window.removeEventListener('resize', schedule); };
  }, [layerRef, updatePosition]);

  const isSubmitting = useRef(false);

  async function handleFiles(files: File[]) {
    if (!files.length || uploading) return;
    if (files.length + attachments.length > 5) {
      setUploadError("Maximum 5 images allowed");
      return;
    }
    const invalid = files.find(
      (file) =>
        !["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "image/svg+xml"].includes(file.type.toLowerCase()) ||
        file.size > 10 * 1024 * 1024
    );
    if (invalid) {
      setUploadError("Images must be PNG, JPG, WebP, GIF, or SVG, max 10MB");
      return;
    }
    setUploading(true);
    setUploadError("");
    try {
      const uploaded = await Promise.all(
        files.map(async (file) => {
          const res = await uploadImage(file, { bucket: "attachments" });
          return {
            id: res.id || crypto.randomUUID(),
            name: res.name || file.name,
            url: res.url,
            size: res.size || file.size,
            mimeType: res.mimeType || file.type,
            createdAt: res.createdAt || new Date().toISOString(),
          };
        })
      );
      onChange(localText, [...attachments, ...uploaded]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    isSubmitting.current = false;
  }, [localText, draft.attachments]);

  function handleFormSubmit() {
    if (isSubmitting.current || (!localText.trim() && !attachments.length)) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    isSubmitting.current = true;
    onSubmit(localText, attachments);
  }

  const composer = (
    <form
      ref={form}
      className={`figma-composer-floating ${isDragOver ? "ring-2 ring-[#087BFF] bg-blue-50/20" : ""}`}
      style={{
        position: "fixed",
        left: position.left,
        top: position.top,
        width: position.width,
        maxHeight: position.maxHeight,
        overflowY: "auto",
        zIndex: 60,
      }}
      aria-label="Create new comment"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setIsDragOver(true);
        }
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setIsDragOver(false);
        const files = Array.from(e.dataTransfer.files).filter((file) => file.type.startsWith("image/"));
        if (files.length > 0) {
          await handleFiles(files);
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        handleFormSubmit();
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/svg+xml"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void handleFiles(files);
        }}
      />

      {/* Callout Arrow pointing back to the Pin */}
      <div
        className={`figma-composer-arrow ${isRightSide ? "is-right" : "is-left"}`}
        style={{
          top: isBottomSide ? "calc(100% - 32px)" : isTopSide ? "16px" : "24px",
        }}
        aria-hidden="true"
      />

      <header className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {displayAvatar ? (
            <img
              src={displayAvatar}
              alt={authorName || "Reviewer"}
              className="size-6 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
            />
          ) : (
            <span className="size-6 shrink-0 rounded-full bg-indigo-600 text-white font-bold text-[10px] grid place-items-center">
              {displayInitial}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <strong className="text-xs font-semibold text-zinc-900 block leading-tight shrink-0">
                New Comment
              </strong>
              {draft.elementContext ? (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-50 text-[#087BFF] font-semibold border border-blue-200 inline-flex items-center gap-1 shrink-0">
                  <Crosshair size={10} />
                  &lt;{draft.elementContext.tagName}&gt;
                </span>
              ) : draft.area ? (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium border border-indigo-200 inline-flex items-center gap-1 shrink-0">
                  <Crop size={10} />
                  Area
                </span>
              ) : null}
            </div>
            {(() => {
              const cleanPath = normalizeReviewPath(pagePath);
              const label = cleanPath === "/" ? "Home" : cleanPath === "/products" ? "Products" : cleanPath === "/about" ? "About" : cleanPath;
              return (
                <span className="text-[10px] text-zinc-400 block leading-tight truncate" title={cleanPath}>
                  {label}
                </span>
              );
            })()}
          </div>
        </div>
        <button
          type="button"
          aria-label="Close comment draft"
          title="Close comment (Esc)"
          onClick={flushDraftAndDismiss}
          className="size-6 shrink-0 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 grid place-items-center cursor-pointer transition-colors"
        >
          <X size={15} />
        </button>
      </header>

      {draft.elementContext && (
        <div className="mt-2 rounded-lg border border-blue-200/80 bg-blue-50/50 px-2.5 py-1.5 text-[11px] text-zinc-700">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#0055F4] truncate flex items-center gap-1.5">
              <Crosshair size={12} className="shrink-0" />
              <span className="truncate">{draft.elementContext.label}</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {draft.elementContext.dynamicParentLabel && (
                <span className="rounded bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 border border-amber-200/80">
                  in {draft.elementContext.dynamicParentLabel}
                </span>
              )}
              <button
                type="button"
                title="Select parent container element"
                onClick={() => window.dispatchEvent(new CustomEvent("proofly:select-relative-element", { detail: { direction: "parent" } }))}
                className="rounded border border-blue-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:border-[#087BFF] hover:text-[#087BFF] cursor-pointer transition-colors"
              >
                ↑ Parent
              </button>
              <button
                type="button"
                title="Select child element"
                onClick={() => window.dispatchEvent(new CustomEvent("proofly:select-relative-element", { detail: { direction: "child" } }))}
                className="rounded border border-blue-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:border-[#087BFF] hover:text-[#087BFF] cursor-pointer transition-colors"
              >
                ↓ Child
              </button>
            </div>
          </div>
          {draft.elementContext.breadcrumb && (
            <div className="mt-0.5 truncate font-mono text-[10px] text-zinc-500" title={draft.elementContext.breadcrumb}>
              {draft.elementContext.breadcrumb}
            </div>
          )}
          <div className="mt-0.5 text-[10px] text-zinc-400">
            Click any other element on the page to switch target
          </div>
        </div>
      )}

      <div className="relative mt-2.5">
        {activeMention && filteredMentions.length > 0 && (
          <div
            role="listbox"
            aria-label="Mention suggestions"
            className="mb-1.5 max-h-40 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg"
          >
            <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Tag teammate
            </div>
            {filteredMentions.map((person, idx) => (
              <button
                type="button"
                key={person.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectMentionUser(person.name);
                }}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  idx === mentionIndex
                    ? "bg-blue-50 text-[#087BFF] font-semibold"
                    : "text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                {person.avatar ? (
                  <img
                    src={person.avatar}
                    alt={person.name}
                    className="size-5 rounded-full object-cover flex-shrink-0"
                  />
                ) : (
                  <span
                    className="size-5 rounded-full text-white text-[10px] font-bold grid place-items-center flex-shrink-0"
                    style={{ backgroundColor: person.color || "#087BFF" }}
                  >
                    {person.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="truncate flex-1">{person.name}</span>
                {person.role && (
                  <span className="text-[10px] text-zinc-400 capitalize">{person.role}</span>
                )}
              </button>
            ))}
          </div>
        )}

        <textarea
          ref={input}
          aria-label="Comment content"
          placeholder={
            draft.area
              ? "Leave feedback on this area... (@ to tag, Ctrl+V to paste image)"
              : "Leave a comment... (@ to tag someone, Ctrl+V to paste image)"
          }
          maxLength={2000}
          rows={3}
          value={localText}
          onChange={(event) => handleTextChange(event.target.value, event.target.selectionStart ?? undefined)}
          onClick={(event) => {
            const caret = event.currentTarget.selectionStart ?? localText.length;
            setActiveMention(detectActiveMention(localText, caret));
          }}
          onPaste={(event) => {
            const items = Array.from(event.clipboardData?.items || []);
            const imageFiles = items
              .filter((item) => item.type.startsWith("image/"))
              .map((item) => item.getAsFile())
              .filter((file): file is File => Boolean(file));
            if (imageFiles.length > 0) {
              event.preventDefault();
              void handleFiles(imageFiles);
            }
          }}
          className="w-full p-2 text-xs text-zinc-800 placeholder:text-zinc-400 bg-zinc-50/70 border border-zinc-200 rounded-lg focus:outline-none focus:border-[#087BFF] focus:ring-2 focus:ring-[#087BFF]/20 focus:bg-white resize-none transition-all"
          onKeyDown={(event) => {
            if (activeMention && filteredMentions.length > 0) {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setMentionIndex((prev) => (prev + 1) % filteredMentions.length);
                return;
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setMentionIndex((prev) => (prev - 1 + filteredMentions.length) % filteredMentions.length);
                return;
              }
              if ((event.key === "Enter" && !event.ctrlKey && !event.metaKey) || event.key === "Tab") {
                event.preventDefault();
                const picked = filteredMentions[mentionIndex] || filteredMentions[0];
                if (picked) selectMentionUser(picked.name);
                return;
              }
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setActiveMention(null);
                return;
              }
            }
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
              event.preventDefault();
              event.stopPropagation();
              handleFormSubmit();
            }
          }}
        />
      </div>

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {attachments.map((att) => (
            <div key={att.id} className="relative group size-12 rounded border border-zinc-200 overflow-hidden bg-zinc-50 flex-shrink-0">
              <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(localText, attachments.filter((a) => a.id !== att.id))}
                className="absolute top-0.5 right-0.5 size-4 bg-zinc-800/80 hover:bg-zinc-950 text-white rounded-full flex items-center justify-center shadow-sm cursor-pointer"
                title={`Remove ${att.name}`}
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}

      {uploading && (
        <div className="flex items-center gap-1.5 text-[11px] text-[#087BFF] mt-1.5">
          <Loader2 size={12} className="animate-spin" />
          <span>Uploading attachment...</span>
        </div>
      )}

      {uploadError && (
        <p className="text-[11px] text-rose-500 mt-1">{uploadError}</p>
      )}

      <footer className="flex items-center justify-between mt-2.5 pt-1.5 border-t border-zinc-100 text-[10px]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            title="Attach images (or paste with Ctrl+V)"
            aria-label="Attach images"
            className="size-6 rounded text-zinc-500 hover:text-[#087BFF] hover:bg-blue-50 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Paperclip size={13} />
          </button>

          <Popover open={picker === "mention"} onOpenChange={(open) => setPicker(open ? "mention" : null)}>
            <PopoverTrigger asChild>
              <button
                type="button"
                title="Tag someone (@mention)"
                aria-label="Tag someone"
                className="size-6 rounded text-zinc-500 hover:text-[#087BFF] hover:bg-blue-50 flex items-center justify-center transition-colors cursor-pointer"
              >
                <AtSign size={13} />
              </button>
            </PopoverTrigger>
            <PopoverContent
              side="top"
              align="start"
              collisionPadding={16}
              onOpenAutoFocus={(e) => e.preventDefault()}
              className="w-48 p-1 bg-white shadow-lg border-zinc-200 max-h-52 overflow-y-auto z-[70]"
            >
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Mention person
              </div>
              {mentionUsers.map((person) => (
                <button
                  type="button"
                  key={person.id}
                  onClick={() => selectMentionUser(person.name)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-zinc-700 hover:bg-blue-50 hover:text-[#087BFF] transition-colors cursor-pointer"
                >
                  {person.avatar ? (
                    <img
                      src={person.avatar}
                      alt={person.name}
                      className="size-5 rounded-full object-cover flex-shrink-0"
                    />
                  ) : (
                    <span
                      className="size-5 rounded-full text-white text-[10px] font-bold grid place-items-center flex-shrink-0"
                      style={{ backgroundColor: person.color || "#087BFF" }}
                    >
                      {person.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate flex-1 font-medium">{person.name}</span>
                  {person.role && (
                    <span className="text-[10px] text-zinc-400 capitalize">{person.role}</span>
                  )}
                </button>
              ))}
            </PopoverContent>
          </Popover>

          <Popover open={picker === "emoji"} onOpenChange={(open) => setPicker(open ? "emoji" : null)}>
            <PopoverTrigger asChild>
              <button
                type="button"
                title="Insert emoji"
                aria-label="Insert emoji"
                className="size-6 rounded text-zinc-500 hover:text-[#087BFF] hover:bg-blue-50 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Smile size={13} />
              </button>
            </PopoverTrigger>
            <PopoverContent
              side="top"
              align="start"
              collisionPadding={16}
              onOpenAutoFocus={(e) => e.preventDefault()}
              className="w-auto p-1 bg-white shadow-lg border-zinc-200 rounded-full flex items-center gap-0.5 z-[70]"
            >
              {["👍", "❤️", "😊", "🎉", "🚀", "👀", "🔥", "✅"].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => insertTextAtCursor(emoji)}
                  className="size-7 rounded-full hover:bg-zinc-100 flex items-center justify-center text-sm transition-transform hover:scale-125 cursor-pointer"
                  aria-label={`Insert ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </PopoverContent>
          </Popover>

          <span className="text-zinc-400 hidden sm:flex items-center gap-0.5 font-mono ml-1">
            <CornerDownLeft size={10} /> ⌘/Ctrl+Enter
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-2.5 py-1.5 text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100 rounded-md font-medium cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploading || (!localText.trim() && !attachments.length)}
            className="flex items-center gap-1 px-3 py-1.5 bg-[#087BFF] hover:bg-[#0055F4] disabled:opacity-40 text-white rounded-md font-medium cursor-pointer shadow-sm transition-all disabled:cursor-not-allowed"
          >
            <Send size={11} />
            <span>Post comment</span>
          </button>
        </div>
      </footer>
    </form>
  );
  return createPortal(composer, document.body);
}
