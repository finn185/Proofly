import { useEffect, useLayoutEffect, useRef, useCallback, useState, forwardRef } from "react";
import { Check, MessageSquare } from "lucide-react";
import { PARTICIPANTS } from "@/review/mockData";
import { ISSUE_STATUS_LABEL, type Issue } from "@/review/types";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";

interface FigmaPinProps {
  actions?: React.ReactNode;
  issue: Issue;
  isSelected: boolean;
  isDragging?: boolean;
  onClick: (event: React.MouseEvent) => void;
  onOpen: () => void;
  innerRef?: React.Ref<HTMLDivElement>;
  onHover?: (id: string | null) => void;
  onPointerDown?: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (event: React.PointerEvent<HTMLDivElement>) => void;
}

export const FigmaPin = forwardRef<HTMLDivElement, FigmaPinProps>(function FigmaPin(
  { issue, isSelected, isDragging, onClick, onOpen, onHover, onPointerDown, onPointerMove, onPointerUp, actions },
  ref
) {
  const [imgFailed, setImgFailed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const internalRef = useRef<HTMLDivElement>(null);

  const setRootRef = useCallback(
    (node: HTMLDivElement | null) => {
      (internalRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    },
    [ref]
  );

  const [placement, setPlacement] = useState<{
    v: "top" | "bottom";
    h: "center" | "left" | "right";
  }>(() => ({
    v: (issue.anchor?.y ?? 50) < 18 ? "bottom" : "top",
    h: (issue.anchor?.x ?? 50) < 18 ? "left" : (issue.anchor?.x ?? 50) > 82 ? "right" : "center",
  }));

  const updatePlacement = useCallback(() => {
    const el = internalRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const container = el.closest("[data-demo-scroll]") || document.documentElement;
    const contRect = container.getBoundingClientRect();

    const spaceAbove = rect.top - contRect.top;
    const spaceBelow = contRect.bottom - rect.bottom;

    const v: "top" | "bottom" =
      (spaceAbove < 160 && spaceBelow >= 120) || (issue.anchor?.y ?? 50) < 15
        ? "bottom"
        : "top";

    const pinCenter = rect.left + rect.width / 2;
    let h: "center" | "left" | "right" = "center";
    if (pinCenter - 130 < contRect.left || (issue.anchor?.x ?? 50) < 16) {
      h = "left";
    } else if (pinCenter + 130 > contRect.right || (issue.anchor?.x ?? 50) > 84) {
      h = "right";
    }

    setPlacement((prev) => (prev.v === v && prev.h === h ? prev : { v, h }));
  }, [issue.anchor?.x, issue.anchor?.y]);

  useLayoutEffect(() => {
    if (previewOpen) {
      updatePlacement();
    }
  }, [previewOpen, updatePlacement]);

  useEffect(() => {
    if (!previewOpen) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        updatePlacement();
      });
    };
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [previewOpen, updatePlacement]);

  useEffect(() => { if (isDragging) setPreviewOpen(false); }, [isDragging]);
  useEffect(() => {
    if (!previewOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.figma-pin-wrapper')?.id !== `figma-pin-${issue.id}`) setPreviewOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside, true);
    return () => document.removeEventListener('pointerdown', closeOutside, true);
  }, [previewOpen, issue.id]);
  useEscapeDismiss(previewOpen && !isDragging, () => setPreviewOpen(false), ESCAPE_PRIORITY.panelSelection);
  const participant = PARTICIPANTS.find((p) => p.name === issue.author);
  const avatarUrl = participant?.avatar;
  const initial = (issue.author || "U").charAt(0).toUpperCase();
  const themeColor = participant?.color || "#087BFF";
  const isResolved = issue.status === "done";
  const commentCount = issue.comments?.length || 0;

  const statusLabel = ISSUE_STATUS_LABEL[issue.status];

  const statusColor =
    issue.status === "done"
      ? "bg-emerald-100 text-emerald-700 border-emerald-200"
      : issue.status === "in-progress"
      ? "bg-amber-100 text-amber-700 border-amber-200"
      : issue.status === "in-review"
      ? "bg-purple-100 text-purple-700 border-purple-200"
      : "bg-blue-100 text-blue-700 border-blue-200";

  return (
    <div
      ref={setRootRef}
      id={`figma-pin-${issue.id}`}
      data-preview-open={previewOpen && !isDragging || undefined}
      className={`figma-pin-wrapper group ${isSelected ? "is-selected" : ""} ${
        isDragging ? "is-dragging" : ""
      } ${isResolved ? "is-resolved" : ""}`}
      style={{
        left: `${issue.anchor?.x}%`,
        top: `${issue.anchor?.y}%`,
      }}
      onMouseEnter={() => { if (!isDragging) setPreviewOpen(true); onHover?.(issue.id); }}
      onMouseLeave={(event) => { if (!event.currentTarget.contains(document.activeElement)) setPreviewOpen(false); onHover?.(null); }}
      onFocus={() => { if (!isDragging) setPreviewOpen(true); }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPreviewOpen(false); }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      {/* Ripple Wave when selected */}
      {isSelected && <div className="figma-selected-ripple" />}
      {/* Clickable Pin Button */}
      <button
        type="button"
        className="figma-pin-button"
        onClick={(event) => { onClick(event); setPreviewOpen(true); }}
        aria-label={`Feedback ${issue.code}: ${issue.title}`}
        aria-pressed={isSelected}
        aria-controls={`review-pin-preview-${issue.id}`}
        aria-expanded={previewOpen && !isDragging}
      >
        {/* Speech Bubble Shell */}
        <div className="figma-pin-shell">
          <svg
            width="38"
            height="42"
            viewBox="0 0 38 42"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="figma-pin-svg"
            aria-hidden="true"
          >
            {/* Main speech bubble shape: tail points to (4, 39.5) */}
            <path
              d="M 19 2
                 C 28.389 2 36 9.611 36 19
                 C 36 28.389 28.389 36 19 36
                 C 16.5 36 14.15 35.45 12.05 34.45
                 L 4 39.5
                 L 6.9 30.1
                 C 3.85 27.05 2 23.25 2 19
                 C 2 9.611 9.611 2 19 2
                 Z"
              className="figma-pin-shape"
            />
          </svg>

          {/* Circular Avatar Face */}
          <div className="figma-pin-avatar-container">
            {avatarUrl && !imgFailed ? (
              <img
                src={avatarUrl}
                alt={issue.author}
                draggable={false}
                className="figma-pin-avatar-img select-none pointer-events-none"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <div
                className="figma-pin-avatar-fallback"
                style={{ backgroundColor: themeColor }}
              >
                {initial}
              </div>
            )}
          </div>

          {/* Top-Right Badge: Issue Code (e.g. #1, #2) */}
          <span className="figma-pin-code-badge" title={`ID: ${issue.code}`}>
            {issue.code.replace("#", "")}
          </span>

          {/* Bottom-Right Resolved Checkmark Badge */}
          {isResolved && (
            <span className="figma-pin-resolved-badge" title="Resolved">
              <Check size={9} strokeWidth={3.5} />
            </span>
          )}
        </div>
      </button>

      {/* Active Callout Label on Canvas when Pin is Selected */}
      {isSelected && (!issue.area || issue.area.kind === "arrow" || issue.area.kind === "pen") && (
        <div
          className={`figma-pin-active-label ${
            (issue.anchor?.x ?? 0) > 65 ? "align-left" : ""
          }`}
        >
          <span className="truncate max-w-[170px] inline-block font-medium">
            {issue.title || issue.code}
          </span>
          {actions}
        </div>
      )}

      {/* Figma-Style Interactive Hover Preview Tooltip Card */}
      <div
        className={`figma-pin-tooltip placement-${placement.v} align-${placement.h}`}
        id={`review-pin-preview-${issue.id}`}
        role="group"
        aria-label={`Preview feedback ${issue.code}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100">
          <div className="flex items-center gap-1.5 min-w-0">
            {avatarUrl && !imgFailed ? (
              <img
                src={avatarUrl}
                alt={issue.author}
                className="size-4.5 rounded-full object-cover shrink-0"
              />
            ) : (
              <span
                className="size-4.5 rounded-full text-[9px] font-bold text-white grid place-items-center shrink-0"
                style={{ backgroundColor: themeColor }}
              >
                {initial}
              </span>
            )}
            <strong className="text-[11px] font-semibold text-zinc-800 truncate">
              {issue.author}
            </strong>
            <span className="text-[9px] text-zinc-400 font-normal">
              · {issue.createdAt}
            </span>
          </div>
          <span
            className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium border shrink-0 ${statusColor}`}
          >
            {statusLabel}
          </span>
        </div>

        <p className="text-[11px] font-medium text-zinc-700 leading-snug line-clamp-2 my-1.5 break-words">
          {issue.title}
        </p>

        <div className="flex items-center justify-between pt-1 border-t border-zinc-100 text-[10px] text-zinc-500">
          <span className="flex items-center gap-1 text-zinc-500">
            <MessageSquare size={11} className="text-zinc-400" />
            <b>{commentCount}</b> replies
          </span>
          <button
            type="button"
            aria-label={`Open feedback ${issue.code}`}
            className="pin-open-issue text-[#087BFF] font-semibold hover:underline flex items-center gap-0.5"
            onClick={() => {
              setPreviewOpen(false);
              onOpen();
            }}
          >
            Open feedback →
          </button>
        </div>
      </div>
    </div>
  );
});

export function FigmaDraftPin({
  x,
  y,
  authorName,
  authorAvatar,
  onPointerDown,
}: {
  x: number;
  y: number;
  authorName?: string;
  authorAvatar?: string;
  onPointerDown?: (event: React.PointerEvent<HTMLDivElement>) => void;
}) {
  const lan = PARTICIPANTS.find((p) => p.name === "Alex" || p.name === "Lan");
  const displayAvatar = authorAvatar || lan?.avatar;
  const displayInitial = (authorName || "Lan").slice(0, 1).toUpperCase();

  return (
    <div
      className="figma-draft-pin"
      style={{ left: `${x}%`, top: `${y}%` }}
      aria-label="New comment pin location"
      onPointerDown={onPointerDown}
    >
      {/* Expanding Ripple Wave at the Tip */}
      <div className="figma-draft-ripple" />

      <div className="figma-pin-shell relative">
        <svg
          width="38"
          height="42"
          viewBox="0 0 38 42"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="figma-pin-svg"
          aria-hidden="true"
        >
          <path
            d="M 19 2
               C 28.389 2 36 9.611 36 19
               C 36 28.389 28.389 36 19 36
               C 16.5 36 14.15 35.45 12.05 34.45
               L 4 39.5
               L 6.9 30.1
               C 3.85 27.05 2 23.25 2 19
               C 2 9.611 9.611 2 19 2
               Z"
            className="figma-pin-shape stroke-[#0d99ff]! stroke-2!"
            fill="#ffffff"
          />
        </svg>

        <div className="figma-pin-avatar-container ring-2 ring-[#0d99ff]">
          {displayAvatar ? (
            <img
              src={displayAvatar}
              alt={authorName || "Reviewer"}
              draggable={false}
              className="figma-pin-avatar-img select-none pointer-events-none"
            />
          ) : (
            <div className="figma-pin-avatar-fallback bg-indigo-600">{displayInitial}</div>
          )}
        </div>

        {/* Plus Badge */}
        <span className="figma-pin-code-badge bg-[#0d99ff]! text-white">
          +
        </span>
      </div>
    </div>
  );
}

export function FigmaAnnotationPin({ number }: { number: number | string }) {
  return (
    <div className="figma-annotation-pin-wrapper pointer-events-none">
      <svg
        width="34"
        height="38"
        viewBox="0 0 38 42"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="figma-pin-svg"
        aria-hidden="true"
      >
        <path
          d="M 19 2
             C 28.389 2 36 9.611 36 19
             C 36 28.389 28.389 36 19 36
             C 16.5 36 14.15 35.45 12.05 34.45
             L 4 39.5
             L 6.9 30.1
             C 3.85 27.05 2 23.25 2 19
             C 2 9.611 9.611 2 19 2
             Z"
          fill="#087BFF"
          stroke="#0055F4"
          strokeWidth="1.5"
        />
      </svg>
      <div className="figma-annotation-pin-content">{number}</div>
    </div>
  );
}
