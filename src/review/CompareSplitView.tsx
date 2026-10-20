import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import {
  ArrowRight,
  Columns2,
  FileText,
  Link2,
  Unlink2,
  X,
  Crosshair,
  MessageSquare,
  Pencil,
  ExternalLink,
  Layers,
  Square,
  Circle as CircleIcon,
  MoveUpRight,
  Highlighter,
  Move,
  Check,
  Sparkles,
} from "lucide-react";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import ProxyPreview from "./ProxyPreview";
import { CommentLayer } from "./CommentLayer";
import AnnotationLayer from "./AnnotationLayer";
import type { DocumentPoint } from "./documentCoordinates";
import type {
  Annotation,
  CompareSelection,
  Issue,
  IssueArea,
  ReviewVersion,
  TextEdit,
} from "./types";
import "./CompareSplitView.css";

interface CompareSplitViewProps {
  selection: CompareSelection;
  versions: ReviewVersion[];
  currentVersionId: string;
  issues: Issue[];
  annotations?: Annotation[];
  textEdits: TextEdit[];
  projectId: string;
  websiteUrl: string;
  projectName: string;
  route: string;
  onNavigate: (path: string) => void;
  onClose: () => void;
  onOpenIssue: (issue: Issue) => void;
}

type CompareViewMode = "split" | "proposals";
type DiffCategoryFilter = "all" | "feedback" | "markups" | "text";

export interface DiffToken {
  type: "eq" | "del" | "ins";
  text: string;
}

/**
 * Word-level LCS diff algorithm so reviewers can see both inline word-by-word
 * highlights AND structured Before / After rows.
 */
export function computeWordDiff(beforeText: string, afterText: string): DiffToken[] {
  const beforeWords = (beforeText || "").split(/(\s+)/).filter((w) => w.length > 0);
  const afterWords = (afterText || "").split(/(\s+)/).filter((w) => w.length > 0);

  const n = beforeWords.length;
  const m = afterWords.length;

  if (n * m > 40000) {
    return [
      ...(beforeText ? [{ type: "del" as const, text: beforeText }] : []),
      ...(afterText ? [{ type: "ins" as const, text: afterText }] : []),
    ];
  }

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (beforeWords[i] === afterWords[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (beforeWords[i] === afterWords[j]) {
      raw.push({ type: "eq", text: beforeWords[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "del", text: beforeWords[i] });
      i++;
    } else {
      raw.push({ type: "ins", text: afterWords[j] });
      j++;
    }
  }
  while (i < n) {
    raw.push({ type: "del", text: beforeWords[i++] });
  }
  while (j < m) {
    raw.push({ type: "ins", text: afterWords[j++] });
  }

  const merged: DiffToken[] = [];
  for (const token of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === token.type) {
      prev.text += token.text;
    } else {
      merged.push({ ...token });
    }
  }
  return merged;
}

function formatVersionLabel(v: ReviewVersion): string {
  const shortTitle = v.title.length > 18 ? `${v.title.slice(0, 18)}…` : v.title;
  return `V${v.ordinal} · ${shortTitle}${v.isCurrent ? " (Current)" : ""}`;
}

function describeSelector(selector: string): string {
  if (!selector) return "Page Element";
  const parts = selector.split(">").map((s) => s.trim());
  const last = parts[parts.length - 1] || selector;
  const tagMatch = last.match(/^([a-z0-9]+)/i);
  const tag = tagMatch ? tagMatch[1].toLowerCase() : "element";
  const labelMap: Record<string, string> = {
    h1: "Main Heading <h1>",
    h2: "Section Heading <h2>",
    h3: "Subheading <h3>",
    h4: "Heading <h4>",
    p: "Paragraph <p>",
    a: "Link / CTA <a>",
    button: "Button <button>",
    span: "Inline Text <span>",
    li: "List Item <li>",
    div: "Container <div>",
  };
  return labelMap[tag] || `<${tag}>`;
}

function describeMarkupKind(kind: Annotation["kind"] | IssueArea["kind"]): string {
  switch (kind) {
    case "rectangle":
      return "Rectangle Box";
    case "circle":
      return "Circle Highlight";
    case "arrow":
      return "Arrow Pointer";
    case "pen":
      return "Freehand Sketch";
    case "highlight":
      return "Text Highlighter";
    default:
      return "Visual Markup";
  }
}

function MarkupKindIcon({ kind }: { kind: Annotation["kind"] | IssueArea["kind"] }) {
  switch (kind) {
    case "rectangle":
      return <Square size={14} />;
    case "circle":
      return <CircleIcon size={14} />;
    case "arrow":
      return <MoveUpRight size={14} />;
    case "highlight":
      return <Highlighter size={14} />;
    case "pen":
    default:
      return <Pencil size={14} />;
  }
}

interface IssueDiffEntry {
  id: string;
  issue: Issue;
  beforeIssue?: Issue;
  changeKind: "added" | "resolved" | "moved" | "removed";
}

interface MarkupDiffEntry {
  id: string;
  annotation: Annotation;
  linkedIssue?: Issue;
  changeKind: "added" | "removed";
}

const NOOP_COMMENT = (_point: DocumentPoint, _area?: IssueArea, _id?: string) => false;
const NOOP_CHANGE = (_next: Annotation[], _label: string, _before?: Annotation[]) => {};

export default function CompareSplitView({
  selection,
  versions,
  currentVersionId,
  issues,
  annotations = [],
  textEdits,
  projectId,
  websiteUrl,
  projectName,
  route,
  onNavigate,
  onClose,
  onOpenIssue,
}: CompareSplitViewProps) {
  const [mode, setMode] = useState<CompareViewMode>("split");
  const [diffFilter, setDiffFilter] = useState<DiffCategoryFilter>("all");
  const [syncScroll, setSyncScroll] = useState(true);
  const [previewShowAfter, setPreviewShowAfter] = useState(true);

  // Layer visibility toggles
  const [showPinsLayer, setShowPinsLayer] = useState(true);
  const [showMarkupsLayer, setShowMarkupsLayer] = useState(true);
  const [showTextHighlights, setShowTextHighlights] = useState(true);

  const [leftId, setLeftId] = useState<string>(() => {
    if (selection.left && selection.left !== selection.right) {
      return selection.left;
    }
    if (versions.length >= 2) {
      const other = versions.find((v) => v.id !== selection.right);
      return other ? other.id : "before";
    }
    return "before";
  });

  const [rightId, setRightId] = useState<string>(() => {
    return selection.right || currentVersionId || (versions[0]?.id ?? "");
  });

  const [activeDiffKey, setActiveDiffKey] = useState<string | null>(null);
  const [selectedCompareIssueId, setSelectedCompareIssueId] = useState<string | null>(null);
  const [selectedCompareMarkupId, setSelectedCompareMarkupId] = useState<string | null>(null);
  const [scrollSeq, setScrollSeq] = useState(0);

  // Synchronized scroll targets for Left, Right, and Inspector ProxyPreviews
  const [leftSyncTarget, setLeftSyncTarget] = useState<{ ratio: number; scrollY?: number; seq: number } | null>(null);
  const [rightSyncTarget, setRightSyncTarget] = useState<{ ratio: number; scrollY?: number; seq: number } | null>(null);
  const [inspectorSyncTarget, setInspectorSyncTarget] = useState<{
    ratio: number;
    scrollY?: number;
    seq: number;
  } | null>(null);
  const syncSeqRef = useRef(1);

  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const inspectorPaneRef = useRef<HTMLDivElement>(null);

  // Dynamically measure pane sizes so the website preview fills the entire pane (never tiny)
  const [splitPaneSize, setSplitPaneSize] = useState({ width: 700, height: 760 });
  const [inspectorPaneSize, setInspectorPaneSize] = useState({ width: 960, height: 760 });

  useEffect(() => {
    const target = mode === "split" ? rightPaneRef.current : inspectorPaneRef.current;
    if (!target) return;
    const measure = () => {
      const rect = target.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        if (mode === "split") {
          setSplitPaneSize((prev) =>
            Math.abs(prev.width - rect.width) < 2 && Math.abs(prev.height - rect.height) < 2
              ? prev
              : { width: Math.round(rect.width), height: Math.round(rect.height) }
          );
        } else {
          setInspectorPaneSize((prev) =>
            Math.abs(prev.width - rect.width) < 2 && Math.abs(prev.height - rect.height) < 2
              ? prev
              : { width: Math.round(rect.width), height: Math.round(rect.height) }
          );
        }
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(target);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [mode]);

  useEscapeDismiss(true, onClose, ESCAPE_PRIORITY.modal);

  // Scopes for AnnotationLayer
  const leftScope = `${projectId}:${leftId}:${route}`;
  const rightScope = `${projectId}:${rightId}:${route}`;

  const leftIssues = useMemo(() => {
    if (leftId === "before") return [];
    const onRoute = issues.filter((i) => i.versionId === leftId && (!i.pagePath || i.pagePath === route));
    if (onRoute.length > 0) return onRoute;
    return issues.filter((i) => i.versionId === leftId);
  }, [issues, leftId, route]);

  const rightIssues = useMemo(() => {
    const onRoute = issues.filter((i) => i.versionId === rightId && (!i.pagePath || i.pagePath === route));
    if (onRoute.length > 0) return onRoute;
    const inVersion = issues.filter((i) => i.versionId === rightId);
    if (inVersion.length > 0) return inVersion;
    return issues;
  }, [issues, rightId, route]);

  const leftAnnotations = useMemo(() => {
    if (leftId === "before") return [];
    const exact = annotations.filter((a) => a.scope === leftScope);
    const list = exact.length > 0 ? exact : annotations.filter((a) => a.scope.startsWith(`${projectId}:${leftId}:`));
    return list.map((a) => (a.scope === leftScope ? a : { ...a, scope: leftScope }));
  }, [annotations, leftId, leftScope, projectId]);

  const rightAnnotations = useMemo(() => {
    const exact = annotations.filter((a) => a.scope === rightScope);
    const list =
      exact.length > 0
        ? exact
        : annotations.filter((a) => a.scope.startsWith(`${projectId}:${rightId}:`)).length > 0
          ? annotations.filter((a) => a.scope.startsWith(`${projectId}:${rightId}:`))
          : annotations.filter((a) => a.scope.startsWith(`${projectId}:`));
    return list.map((a) => (a.scope === rightScope ? a : { ...a, scope: rightScope }));
  }, [annotations, rightScope, projectId, rightId]);

  const leftTextEdits = useMemo(() => {
    if (leftId === "before") return [];
    return textEdits.filter((e) => e.version_key === leftId && e.page_path === route);
  }, [textEdits, leftId, route]);

  const rightTextEdits = useMemo(() => {
    const exact = textEdits.filter((e) => e.version_key === rightId && e.page_path === route);
    if (exact.length > 0) return exact;
    const onRoute = textEdits.filter((e) => e.page_path === route);
    return onRoute.length > 0 ? onRoute : textEdits;
  }, [textEdits, rightId, route]);

  // Compute structured Diffs for Feedback Issues, Visual Markups (standalone + comment-linked areas), and Text Edits
  const issueDiffs = useMemo<IssueDiffEntry[]>(() => {
    const leftMap = new Map(leftIssues.map((i) => [i.id, i]));
    const entries: IssueDiffEntry[] = [];

    for (const rIssue of rightIssues) {
      const lIssue = leftMap.get(rIssue.id) || leftIssues.find((li) => li.code === rIssue.code);
      if (lIssue) {
        leftMap.delete(lIssue.id);
        const posChanged =
          Math.abs((lIssue.anchor?.x ?? 0) - (rIssue.anchor?.x ?? 0)) > 0.5 ||
          Math.abs((lIssue.anchor?.y ?? 0) - (rIssue.anchor?.y ?? 0)) > 0.5;
        if (rIssue.status === "done" && lIssue.status !== "done") {
          entries.push({ id: `issue-${rIssue.id}`, issue: rIssue, beforeIssue: lIssue, changeKind: "resolved" });
        } else if (posChanged) {
          entries.push({ id: `issue-${rIssue.id}`, issue: rIssue, beforeIssue: lIssue, changeKind: "moved" });
        } else {
          entries.push({
            id: `issue-${rIssue.id}`,
            issue: rIssue,
            beforeIssue: lIssue,
            changeKind: rIssue.status === "done" ? "resolved" : "added",
          });
        }
      } else {
        entries.push({
          id: `issue-${rIssue.id}`,
          issue: rIssue,
          changeKind: rIssue.status === "done" ? "resolved" : "added",
        });
      }
    }

    if (leftId !== "before") {
      for (const lIssue of leftMap.values()) {
        entries.push({ id: `issue-removed-${lIssue.id}`, issue: lIssue, changeKind: "removed" });
      }
    }

    return entries;
  }, [leftIssues, rightIssues, leftId]);

  const markupDiffs = useMemo<MarkupDiffEntry[]>(() => {
    const entries: MarkupDiffEntry[] = [];
    const seenIds = new Set<string>();

    // 1. Standalone visual markups from AnnotationLayer
    for (const ann of rightAnnotations) {
      seenIds.add(ann.id);
      entries.push({
        id: `markup-${ann.id}`,
        annotation: ann,
        changeKind: "added",
      });
    }

    // 2. Comment-linked visual regions/drawings (rectangles, circles, arrows, pen strokes) on Issues
    for (const rIssue of rightIssues) {
      if (!rIssue.area) continue;
      const syntheticId = `area-${rIssue.id}`;
      if (seenIds.has(syntheticId)) continue;
      seenIds.add(syntheticId);
      const areaKind = rIssue.area.kind || "rectangle";
      entries.push({
        id: `markup-${syntheticId}`,
        linkedIssue: rIssue,
        annotation: {
          id: syntheticId,
          scope: rightScope,
          kind: areaKind,
          color: rIssue.area.color || "#087BFF",
          x: rIssue.area.x,
          y: rIssue.area.y,
          w: rIssue.area.w,
          h: rIssue.area.h,
          points: rIssue.area.points || [],
          note: rIssue.title || "",
        },
        changeKind: "added",
      });
    }

    return entries;
  }, [rightAnnotations, rightIssues, rightScope]);

  const pageTextEdits = rightTextEdits;
  const totalChangesCount = issueDiffs.length + markupDiffs.length + pageTextEdits.length;

  const activeTextEdit = useMemo(() => {
    if (!activeDiffKey?.startsWith("text-")) return null;
    const editId = activeDiffKey.slice("text-".length);
    return pageTextEdits.find((e) => e.id === editId) || null;
  }, [activeDiffKey, pageTextEdits]);

  const highlightSelectors = useMemo(
    () => (showTextHighlights ? pageTextEdits.map((e) => e.selector) : []),
    [pageTextEdits, showTextHighlights]
  );

  // Bidirectional Sync Scroll between Left and Right ProxyPreview panes
  const handleLeftPreviewScroll = useCallback(
    (scrollY: number, maxScroll: number) => {
      if (!syncScroll) return;
      const ratio = maxScroll > 0 ? scrollY / maxScroll : 0;
      const seq = ++syncSeqRef.current;
      setRightSyncTarget({ ratio, scrollY, seq });
    },
    [syncScroll]
  );

  const handleRightPreviewScroll = useCallback(
    (scrollY: number, maxScroll: number) => {
      if (!syncScroll) return;
      const ratio = maxScroll > 0 ? scrollY / maxScroll : 0;
      const seq = ++syncSeqRef.current;
      setLeftSyncTarget({ ratio, scrollY, seq });
    },
    [syncScroll]
  );

  // Also keep native DOM scroll events synchronized if a scroll event is fired on the pane wrapper
  useEffect(() => {
    const leftEl = leftPaneRef.current;
    const rightEl = rightPaneRef.current;
    if (!leftEl || !rightEl || !syncScroll || mode !== "split") return;

    let isDomSyncing = false;
    const onLeftDomScroll = () => {
      if (isDomSyncing) return;
      isDomSyncing = true;
      const maxL = Math.max(1, leftEl.scrollHeight - leftEl.clientHeight);
      const ratio = leftEl.scrollTop / maxL;
      rightEl.scrollTop = ratio * Math.max(0, rightEl.scrollHeight - rightEl.clientHeight);
      const seq = ++syncSeqRef.current;
      setRightSyncTarget({ ratio, scrollY: leftEl.scrollTop, seq });
      requestAnimationFrame(() => {
        isDomSyncing = false;
      });
    };

    const onRightDomScroll = () => {
      if (isDomSyncing) return;
      isDomSyncing = true;
      const maxR = Math.max(1, rightEl.scrollHeight - rightEl.clientHeight);
      const ratio = rightEl.scrollTop / maxR;
      leftEl.scrollTop = ratio * Math.max(0, leftEl.scrollHeight - leftEl.clientHeight);
      const seq = ++syncSeqRef.current;
      setLeftSyncTarget({ ratio, scrollY: rightEl.scrollTop, seq });
      requestAnimationFrame(() => {
        isDomSyncing = false;
      });
    };

    leftEl.addEventListener("scroll", onLeftDomScroll, { passive: true });
    rightEl.addEventListener("scroll", onRightDomScroll, { passive: true });
    return () => {
      leftEl.removeEventListener("scroll", onLeftDomScroll);
      rightEl.removeEventListener("scroll", onRightDomScroll);
    };
  }, [syncScroll, mode]);

  function scrollToPercentY(yPct: number) {
    const clampedRatio = Math.max(0, Math.min(1, (yPct - 18) / 80));
    const seq = ++syncSeqRef.current;
    if (mode === "split") {
      setRightSyncTarget({ ratio: clampedRatio, seq });
      if (syncScroll) setLeftSyncTarget({ ratio: clampedRatio, seq });
    } else {
      setInspectorSyncTarget({ ratio: clampedRatio, seq });
    }
  }

  function handleSelectIssueDiff(entry: IssueDiffEntry) {
    setActiveDiffKey(entry.id);
    setSelectedCompareIssueId(entry.issue.id);
    setSelectedCompareMarkupId(null);
    const yPct = entry.issue.anchor?.y ?? entry.issue.area?.y ?? 25;
    scrollToPercentY(yPct);
  }

  function handleSelectMarkupDiff(entry: MarkupDiffEntry) {
    setActiveDiffKey(entry.id);
    setSelectedCompareMarkupId(entry.annotation.id);
    setSelectedCompareIssueId(entry.linkedIssue?.id ?? null);
    scrollToPercentY(entry.annotation.y);
  }

  function handleSelectTextDiff(edit: TextEdit) {
    setActiveDiffKey(`text-${edit.id}`);
    setSelectedCompareIssueId(null);
    setSelectedCompareMarkupId(null);
    setScrollSeq((s) => s + 1);
  }

  // Compute responsive targetWidth / availableWidth / height so the preview fills 100% of its pane
  const splitTargetWidth = 1120;
  const splitAvailWidth = Math.max(480, splitPaneSize.width - 12);
  const splitScale = Math.min(1, splitAvailWidth / splitTargetWidth);
  const splitTargetHeight = Math.max(480, Math.round((splitPaneSize.height - 12) / splitScale));

  const inspectorTargetWidth = 1200;
  const inspectorAvailWidth = Math.max(600, inspectorPaneSize.width - 16);
  const inspectorScale = Math.min(1, inspectorAvailWidth / inspectorTargetWidth);
  const inspectorTargetHeight = Math.max(520, Math.round((inspectorPaneSize.height - 16) / inspectorScale));

  const visibleRightIssues = useMemo(() => {
    if (showPinsLayer && showMarkupsLayer) return rightIssues;
    if (showPinsLayer && !showMarkupsLayer) return rightIssues.map((i) => ({ ...i, area: undefined }));
    if (!showPinsLayer && showMarkupsLayer) {
      return rightIssues.filter((i) => Boolean(i.area)).map((i) => ({ ...i, anchor: undefined }));
    }
    return [];
  }, [rightIssues, showPinsLayer, showMarkupsLayer]);

  const visibleLeftIssues = useMemo(() => {
    if (showPinsLayer && showMarkupsLayer) return leftIssues;
    if (showPinsLayer && !showMarkupsLayer) return leftIssues.map((i) => ({ ...i, area: undefined }));
    if (!showPinsLayer && showMarkupsLayer) {
      return leftIssues.filter((i) => Boolean(i.area)).map((i) => ({ ...i, anchor: undefined }));
    }
    return [];
  }, [leftIssues, showPinsLayer, showMarkupsLayer]);

  return (
    <div className="compare-split-container" role="region" aria-label="Compare versions">
      {/* Unified Compare Header (3-zone responsive flex bar, no absolute collision) */}
      <header className="compare-split-header">
        {/* Left: Mode Switcher */}
        <div className="compare-header-left">
          <div className="compare-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "split"}
              className={`compare-mode-tab ${mode === "split" ? "is-active" : ""}`}
              onClick={() => setMode("split")}
            >
              <Columns2 size={15} />
              <span>Side-by-Side</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "proposals"}
              className={`compare-mode-tab ${mode === "proposals" ? "is-active" : ""}`}
              onClick={() => setMode("proposals")}
            >
              <Layers size={15} />
              <span>All Changes</span>
              <span className="compare-tab-badge">{totalChangesCount}</span>
            </button>
          </div>
        </div>

        {/* Center: Version Selectors */}
        <div className="compare-header-center">
          <div className="compare-selector-group">
            <span className="compare-selector-label">Base</span>
            <select
              aria-label="Select base version"
              className="compare-version-select"
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
            >
              <option value="before">Original (Unedited)</option>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
          </div>

          <ArrowRight size={15} className="compare-arrow-icon" />

          <div className="compare-selector-group">
            <span className="compare-selector-label">Compare</span>
            <select
              aria-label="Select target version"
              className="compare-version-select is-target"
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Right: Layer Toggles, Sync Scroll & Close */}
        <div className="compare-header-right">
          <div className="compare-layer-toggles" role="group" aria-label="Visible review layers">
            <button
              type="button"
              className={`compare-layer-pill ${showPinsLayer ? "is-active" : ""}`}
              onClick={() => setShowPinsLayer((v) => !v)}
              title="Toggle feedback pins"
            >
              <MessageSquare size={13} />
              <span>Pins</span>
              <span className="compare-layer-count">{issueDiffs.length}</span>
            </button>
            <button
              type="button"
              className={`compare-layer-pill ${showMarkupsLayer ? "is-active" : ""}`}
              onClick={() => setShowMarkupsLayer((v) => !v)}
              title="Toggle visual markups & drawings"
            >
              <Pencil size={13} />
              <span>Markups</span>
              <span className="compare-layer-count">{markupDiffs.length}</span>
            </button>
            <button
              type="button"
              className={`compare-layer-pill ${showTextHighlights ? "is-active" : ""}`}
              onClick={() => setShowTextHighlights((v) => !v)}
              title="Toggle edited text highlights"
            >
              <FileText size={13} />
              <span>Text</span>
              <span className="compare-layer-count">{pageTextEdits.length}</span>
            </button>
          </div>

          {mode === "split" && (
            <button
              type="button"
              className={`compare-sync-btn ${syncScroll ? "is-active" : ""}`}
              onClick={() => setSyncScroll((val) => !val)}
              aria-pressed={syncScroll}
              title={syncScroll ? "Synchronized scrolling active" : "Synchronized scrolling paused"}
            >
              {syncScroll ? <Link2 size={14} /> : <Unlink2 size={14} />}
              <span>Sync Scroll</span>
            </button>
          )}

          <button
            type="button"
            className="compare-close-btn"
            onClick={onClose}
            aria-label="Close compare mode"
            title="Close compare mode (Esc)"
          >
            <X size={15} />
            <span>Close</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {mode === "split" ? (
        <div className="compare-split-body">
          {/* Left Comparison Pane */}
          <section className="compare-pane is-left" aria-label="Left comparison pane">
            <div className="compare-pane-subbar">
              <div className="compare-pane-badge-wrap">
                <span className="compare-pane-role">BASE</span>
                <span className="compare-pane-badge">
                  {leftId === "before"
                    ? "Original Unedited Page"
                    : formatVersionLabel(versions.find((v) => v.id === leftId) || versions[0])}
                </span>
              </div>
              <span className="compare-pane-counts">
                {leftId === "before"
                  ? "Clean baseline"
                  : `${leftIssues.length} pins · ${leftAnnotations.length} markups · ${leftTextEdits.length} copy edits`}
              </span>
            </div>
            <div ref={leftPaneRef} className="compare-pane-viewport">
              <ProxyPreview
                key={`compare-left-${leftId}`}
                mode="inspect"
                activeTool="select"
                projectId={projectId}
                websiteUrl={websiteUrl}
                name={projectName}
                pagePath={route}
                onNavigate={onNavigate}
                selectedIssueId={selectedCompareIssueId}
                focusRequest={0}
                textEdits={leftTextEdits}
                width={splitTargetWidth}
                availableWidth={splitAvailWidth}
                height={splitTargetHeight}
                compactPadding={true}
                onScrollPositionChange={handleLeftPreviewScroll}
                syncScrollTarget={leftSyncTarget}
              >
                {leftId !== "before" && showMarkupsLayer && (
                  <AnnotationLayer
                    tool="select"
                    markup="rectangle"
                    scope={leftScope}
                    readOnly={true}
                    value={leftAnnotations}
                    onChange={NOOP_CHANGE}
                    selectedIssueId={selectedCompareIssueId}
                    onSelectionChange={() => {}}
                    onComment={NOOP_COMMENT}
                  />
                )}
                {leftId !== "before" && (showPinsLayer || showMarkupsLayer) && (
                  <CommentLayer
                    placing={false}
                    drawing={false}
                    issues={visibleLeftIssues}
                    selectedId={selectedCompareIssueId}
                    onPlace={() => {}}
                    onSelect={(id: string | null) => {
                      setSelectedCompareIssueId(id);
                    }}
                    onOpenIssue={(id: string) => {
                      const target = leftIssues.find((i) => i.id === id);
                      if (target) onOpenIssue(target);
                    }}
                  />
                )}
              </ProxyPreview>
            </div>
          </section>

          {/* Right Comparison Pane */}
          <section className="compare-pane is-right" aria-label="Right comparison pane">
            <div className="compare-pane-subbar">
              <div className="compare-pane-badge-wrap">
                <span className="compare-pane-role is-target">COMPARE</span>
                <span className="compare-pane-badge is-current">
                  {formatVersionLabel(versions.find((v) => v.id === rightId) || versions[0])}
                </span>
              </div>
              <span className="compare-pane-counts">
                {issueDiffs.length} pins · {markupDiffs.length} markups · {pageTextEdits.length} copy edits
              </span>
            </div>
            <div ref={rightPaneRef} className="compare-pane-viewport">
              <ProxyPreview
                key={`compare-right-${rightId}`}
                mode="inspect"
                activeTool="select"
                projectId={projectId}
                websiteUrl={websiteUrl}
                name={projectName}
                pagePath={route}
                onNavigate={onNavigate}
                selectedIssueId={selectedCompareIssueId}
                focusRequest={0}
                textEdits={rightTextEdits}
                highlightSelectors={highlightSelectors}
                activeHighlightSelector={activeTextEdit?.selector || null}
                highlightScrollSeq={scrollSeq}
                width={splitTargetWidth}
                availableWidth={splitAvailWidth}
                height={splitTargetHeight}
                compactPadding={true}
                onScrollPositionChange={handleRightPreviewScroll}
                syncScrollTarget={rightSyncTarget}
              >
                {showMarkupsLayer && (
                  <AnnotationLayer
                    tool="select"
                    markup="rectangle"
                    scope={rightScope}
                    readOnly={true}
                    value={rightAnnotations}
                    onChange={NOOP_CHANGE}
                    selectedIssueId={selectedCompareIssueId}
                    onSelectionChange={() => {}}
                    onComment={NOOP_COMMENT}
                  />
                )}
                {(showPinsLayer || showMarkupsLayer) && (
                  <CommentLayer
                    placing={false}
                    drawing={false}
                    issues={visibleRightIssues}
                    selectedId={selectedCompareIssueId}
                    onPlace={() => {}}
                    onSelect={(id: string | null) => {
                      setSelectedCompareIssueId(id);
                    }}
                    onOpenIssue={(id: string) => {
                      const target = rightIssues.find((i) => i.id === id);
                      if (target) onOpenIssue(target);
                    }}
                  />
                )}
              </ProxyPreview>
            </div>
          </section>
        </div>
      ) : (
        /* Unified All-Changes Diff Inspector (Structured Diff Cards + Live Large Canvas) */
        <div className="compare-proposals-workspace">
          {/* Left Sidebar: All Changes Diff Inspector */}
          <aside className="compare-proposals-sidebar" aria-label="All review changes list">
            <div className="compare-sidebar-header">
              <div className="compare-sidebar-title-row">
                <div>
                  <h3>Change Inspector</h3>
                  <p>Click any item below to locate & highlight it on the live page</p>
                </div>
                <div className="compare-preview-toggle" role="group" aria-label="Website preview state">
                  <button
                    type="button"
                    className={`compare-mini-tab ${previewShowAfter ? "is-active" : ""}`}
                    onClick={() => setPreviewShowAfter(true)}
                  >
                    After
                  </button>
                  <button
                    type="button"
                    className={`compare-mini-tab ${!previewShowAfter ? "is-active" : ""}`}
                    onClick={() => setPreviewShowAfter(false)}
                  >
                    Before
                  </button>
                </div>
              </div>

              {/* Category Summary & Filter Bar */}
              <div className="compare-filter-bar" role="tablist" aria-label="Filter change categories">
                <button
                  type="button"
                  role="tab"
                  aria-selected={diffFilter === "all"}
                  className={`compare-filter-pill ${diffFilter === "all" ? "is-active" : ""}`}
                  onClick={() => setDiffFilter("all")}
                >
                  <span>All</span>
                  <span className="compare-filter-count">{totalChangesCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={diffFilter === "feedback"}
                  className={`compare-filter-pill ${diffFilter === "feedback" ? "is-active" : ""}`}
                  onClick={() => setDiffFilter("feedback")}
                >
                  <MessageSquare size={13} />
                  <span>Feedback</span>
                  <span className="compare-filter-count">{issueDiffs.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={diffFilter === "markups"}
                  className={`compare-filter-pill ${diffFilter === "markups" ? "is-active" : ""}`}
                  onClick={() => setDiffFilter("markups")}
                >
                  <Pencil size={13} />
                  <span>Markups</span>
                  <span className="compare-filter-count">{markupDiffs.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={diffFilter === "text"}
                  className={`compare-filter-pill ${diffFilter === "text" ? "is-active" : ""}`}
                  onClick={() => setDiffFilter("text")}
                >
                  <FileText size={13} />
                  <span>Copy Diffs</span>
                  <span className="compare-filter-count">{pageTextEdits.length}</span>
                </button>
              </div>
            </div>

            {totalChangesCount > 0 ? (
              <div className="compare-diff-list">
                {/* SECTION 1: Copy / Text Diffs (Structured Before vs After + Word Highlight) */}
                {(diffFilter === "all" || diffFilter === "text") && pageTextEdits.length > 0 && (
                  <div className="compare-diff-section">
                    {diffFilter === "all" && (
                      <div className="compare-section-heading">
                        <FileText size={13} />
                        <span>Copy & Text Changes ({pageTextEdits.length})</span>
                      </div>
                    )}
                    {pageTextEdits.map((edit, idx) => {
                      const isSelected = activeDiffKey === `text-${edit.id}`;
                      const diffTokens = computeWordDiff(edit.before_text, edit.after_text);
                      return (
                        <div
                          key={edit.id}
                          role="button"
                          tabIndex={0}
                          className={`compare-diff-card is-text-card ${isSelected ? "is-selected" : ""}`}
                          onClick={() => handleSelectTextDiff(edit)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleSelectTextDiff(edit);
                            }
                          }}
                        >
                          <div className="compare-diff-card-top">
                            <div className="compare-diff-card-title">
                              <span className="compare-diff-index is-text">T{idx + 1}</span>
                              <span className="compare-diff-element">{describeSelector(edit.selector)}</span>
                              <span className="compare-status-badge is-text">Copy Diff</span>
                            </div>
                            <span className="compare-diff-locate">
                              <Crosshair size={13} />
                              <span>{isSelected ? "Highlighted" : "Locate"}</span>
                            </span>
                          </div>

                          {/* Structured Two-Row Before / After Comparison Box */}
                          <div className="compare-split-diff-box" aria-label="Before and after text comparison">
                            <div className="compare-diff-row is-before">
                              <span className="compare-diff-gutter" title="Original text">
                                −
                              </span>
                              <div className="compare-diff-row-content">
                                {diffTokens
                                  .filter((t) => t.type !== "ins")
                                  .map((token, tokenIdx) =>
                                    token.type === "del" ? (
                                      <del key={tokenIdx} className="diff-word-del">
                                        {token.text}
                                      </del>
                                    ) : (
                                      <span key={tokenIdx}>{token.text}</span>
                                    )
                                  )}
                              </div>
                            </div>
                            <div className="compare-diff-row is-after">
                              <span className="compare-diff-gutter" title="Updated text">
                                +
                              </span>
                              <div className="compare-diff-row-content">
                                {diffTokens
                                  .filter((t) => t.type !== "del")
                                  .map((token, tokenIdx) =>
                                    token.type === "ins" ? (
                                      <ins key={tokenIdx} className="diff-word-ins">
                                        {token.text}
                                      </ins>
                                    ) : (
                                      <span key={tokenIdx}>{token.text}</span>
                                    )
                                  )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* SECTION 2: Feedback & Pin Diffs */}
                {(diffFilter === "all" || diffFilter === "feedback") && issueDiffs.length > 0 && (
                  <div className="compare-diff-section">
                    {diffFilter === "all" && (
                      <div className="compare-section-heading">
                        <MessageSquare size={13} />
                        <span>Feedback Pins & Threads ({issueDiffs.length})</span>
                      </div>
                    )}
                    {issueDiffs.map((entry) => {
                      const isSelected = activeDiffKey === entry.id || selectedCompareIssueId === entry.issue.id;
                      const { issue, beforeIssue, changeKind } = entry;
                      const isArea = Boolean(issue.area);
                      const lastReply =
                        issue.comments && issue.comments.length > 0
                          ? issue.comments[issue.comments.length - 1]
                          : null;

                      return (
                        <div
                          key={entry.id}
                          role="button"
                          tabIndex={0}
                          className={`compare-diff-card ${isSelected ? "is-selected" : ""}`}
                          onClick={() => handleSelectIssueDiff(entry)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleSelectIssueDiff(entry);
                            }
                          }}
                        >
                          <div className="compare-diff-card-top">
                            <div className="compare-diff-card-title">
                              <span className={`compare-diff-index ${issue.status === "done" ? "is-done" : "is-pin"}`}>
                                {issue.code}
                              </span>
                              <span className="compare-diff-element">
                                {isArea ? describeMarkupKind(issue.area!.kind) : "Feedback Pin"}
                              </span>
                              <span className={`compare-status-badge is-${changeKind}`}>
                                {changeKind === "resolved" ? (
                                  <>
                                    <Check size={11} />
                                    <span>Resolved</span>
                                  </>
                                ) : changeKind === "moved" ? (
                                  <>
                                    <Move size={11} />
                                    <span>Moved</span>
                                  </>
                                ) : issue.status === "in-progress" ? (
                                  <span>In Progress</span>
                                ) : (
                                  <span>Open</span>
                                )}
                              </span>
                            </div>
                            <span className="compare-diff-locate">
                              <Crosshair size={13} />
                              <span>{isSelected ? "Focused" : "Locate"}</span>
                            </span>
                          </div>

                          <div className="compare-issue-quote">
                            <p className="compare-issue-title">{issue.title || "Untitled feedback"}</p>
                            {lastReply && (
                              <p className="compare-issue-reply-preview">
                                <strong>{lastReply.author}:</strong> {lastReply.body}
                              </p>
                            )}
                          </div>

                          {/* Change detail callout if moved or has region */}
                          {(changeKind === "moved" || isArea) && (
                            <div className="compare-change-callout">
                              {changeKind === "moved" && beforeIssue?.anchor && issue.anchor && (
                                <span>
                                  Pin moved from ({Math.round(beforeIssue.anchor.x)}%, {Math.round(beforeIssue.anchor.y)}
                                  %) → ({Math.round(issue.anchor.x)}%, {Math.round(issue.anchor.y)}%)
                                </span>
                              )}
                              {isArea && issue.area && (
                                <span>
                                  Highlighted region: {Math.max(1, Math.round(issue.area.w))}% ×{" "}
                                  {Math.max(1, Math.round(issue.area.h))}% at ({Math.round(issue.area.x)}%,{" "}
                                  {Math.round(issue.area.y)}%)
                                </span>
                              )}
                            </div>
                          )}

                          <div className="compare-card-footer">
                            <div className="compare-issue-meta">
                              <span className="compare-author-chip">{issue.author}</span>
                              <span>·</span>
                              <span>{issue.comments?.length || 0} replies</span>
                              {issue.anchor && (
                                <>
                                  <span>·</span>
                                  <span>
                                    Pin ({Math.round(issue.anchor.x)}%, {Math.round(issue.anchor.y)}%)
                                  </span>
                                </>
                              )}
                            </div>

                            <button
                              type="button"
                              className="compare-open-thread-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenIssue(issue);
                              }}
                            >
                              <span>Open Thread</span>
                              <ExternalLink size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* SECTION 3: Visual Markup Diffs */}
                {(diffFilter === "all" || diffFilter === "markups") && markupDiffs.length > 0 && (
                  <div className="compare-diff-section">
                    {diffFilter === "all" && (
                      <div className="compare-section-heading">
                        <Pencil size={13} />
                        <span>Visual Markups & Drawings ({markupDiffs.length})</span>
                      </div>
                    )}
                    {markupDiffs.map((entry, idx) => {
                      const isSelected =
                        activeDiffKey === entry.id || selectedCompareMarkupId === entry.annotation.id;
                      const { annotation, linkedIssue } = entry;
                      return (
                        <button
                          type="button"
                          key={entry.id}
                          className={`compare-diff-card is-markup-card ${isSelected ? "is-selected" : ""}`}
                          onClick={() => handleSelectMarkupDiff(entry)}
                        >
                          <div className="compare-diff-card-top">
                            <div className="compare-diff-card-title">
                              <span
                                className="compare-diff-index is-markup"
                                style={{
                                  backgroundColor: `${annotation.color || "#087BFF"}18`,
                                  color: annotation.color || "#087BFF",
                                  borderColor: `${annotation.color || "#087BFF"}40`,
                                }}
                              >
                                <MarkupKindIcon kind={annotation.kind} />
                              </span>
                              <span className="compare-diff-element">{describeMarkupKind(annotation.kind)}</span>
                              <span
                                className="compare-color-dot"
                                style={{ backgroundColor: annotation.color || "#087BFF" }}
                                title={`Stroke color: ${annotation.color || "#087BFF"}`}
                              />
                              <span className="compare-status-badge is-added">
                                {linkedIssue ? `Linked to ${linkedIssue.code}` : `Markup #${idx + 1}`}
                              </span>
                            </div>
                            <span className="compare-diff-locate">
                              <Crosshair size={13} />
                              <span>{isSelected ? "Focused" : "Locate"}</span>
                            </span>
                          </div>

                          {linkedIssue && (
                            <p className="compare-markup-linked-note">{linkedIssue.title}</p>
                          )}

                          <div className="compare-markup-coords">
                            <span>
                              Position: <strong>{Math.round(annotation.x)}%</strong>,{" "}
                              <strong>{Math.round(annotation.y)}%</strong>
                            </span>
                            <span>·</span>
                            <span>
                              Area: <strong>{Math.max(1, Math.round(annotation.w))}%</strong> ×{" "}
                              <strong>{Math.max(1, Math.round(annotation.h))}%</strong>
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="compare-diff-empty">
                <Sparkles size={32} className="mx-auto mb-3 text-blue-500 opacity-80" />
                <h4>No differences recorded yet</h4>
                <p>
                  Drop feedback pins (<strong>C</strong>), draw visual markups (<strong>M</strong>), or edit live website
                  text (<strong>T</strong>) to inspect all changes here.
                </p>
              </div>
            )}
          </aside>

          {/* Right Live Website Canvas with All Layers (Large Full-Height Preview) */}
          <section className="compare-proposals-canvas" aria-label="Website preview highlighting changes">
            <div ref={inspectorPaneRef} className="compare-pane-viewport">
              <ProxyPreview
                key={`compare-proposals-preview-${previewShowAfter ? rightId : leftId}`}
                mode="inspect"
                activeTool="select"
                projectId={projectId}
                websiteUrl={websiteUrl}
                name={projectName}
                pagePath={route}
                onNavigate={onNavigate}
                selectedIssueId={selectedCompareIssueId}
                focusRequest={0}
                textEdits={previewShowAfter ? pageTextEdits : leftTextEdits}
                highlightSelectors={highlightSelectors}
                activeHighlightSelector={activeTextEdit?.selector || null}
                highlightScrollSeq={scrollSeq}
                width={inspectorTargetWidth}
                availableWidth={inspectorAvailWidth}
                height={inspectorTargetHeight}
                compactPadding={true}
                syncScrollTarget={inspectorSyncTarget}
              >
                {previewShowAfter && showMarkupsLayer && (
                  <AnnotationLayer
                    tool="select"
                    markup="rectangle"
                    scope={rightScope}
                    readOnly={true}
                    value={rightAnnotations}
                    onChange={NOOP_CHANGE}
                    selectedIssueId={selectedCompareIssueId}
                    onSelectionChange={() => {}}
                    onComment={NOOP_COMMENT}
                  />
                )}
                {previewShowAfter && (showPinsLayer || showMarkupsLayer) && (
                  <CommentLayer
                    placing={false}
                    drawing={false}
                    issues={visibleRightIssues}
                    selectedId={selectedCompareIssueId}
                    onPlace={() => {}}
                    onSelect={(id: string | null) => {
                      setSelectedCompareIssueId(id);
                    }}
                    onOpenIssue={(id: string) => {
                      const target = rightIssues.find((i) => i.id === id);
                      if (target) onOpenIssue(target);
                    }}
                  />
                )}
              </ProxyPreview>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
