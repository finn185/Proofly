import { useState, useRef, useEffect, useMemo } from "react";
import { GitCompareArrows, Link2, Unlink2, X, MessageSquare, ArrowRight, Check, Eye } from "lucide-react";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import ProxyPreview from "./ProxyPreview";
import { CommentLayer } from "./CommentLayer";
import type { CompareSelection, Issue, ReviewVersion, TextEdit } from "./types";
import "./CompareSplitView.css";

interface Props {
  selection: CompareSelection;
  versions: ReviewVersion[];
  currentVersionId?: string;
  issues: Issue[];
  textEdits: TextEdit[];
  projectId: string;
  websiteUrl: string;
  projectName: string;
  route: string;
  onNavigate: (path: string) => void;
  onClose: () => void;
  onOpenIssue: (issue: Issue) => void;
}

export default function CompareSplitView({
  selection,
  versions,
  issues,
  textEdits,
  projectId,
  websiteUrl,
  projectName,
  route,
  onNavigate,
  onClose,
  onOpenIssue,
}: Props) {
  // Mode: "split" (Side-by-side canvas) or "proposals" (Text diff)
  const [mode, setMode] = useState<"split" | "proposals">(
    selection.kind === "proposal" ? "proposals" : "split"
  );

  // Version selections: Left vs Right
  const [leftId, setLeftId] = useState<string>(() => {
    if (selection.left && (versions.some((v) => v.id === selection.left) || selection.left === "before")) {
      return selection.left;
    }
    if (versions.length > 1) {
      return versions[versions.length - 1]?.id || versions[0]?.id || "";
    }
    return "before";
  });

  const [rightId, setRightId] = useState<string>(() => {
    if (selection.right && versions.some((v) => v.id === selection.right)) {
      return selection.right;
    }
    return versions.find((v) => v.isCurrent)?.id || versions[0]?.id || "";
  });

  const [syncScroll, setSyncScroll] = useState(true);

  // Scroll synchronization refs
  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const isSyncing = useRef(false);

  // Dismiss on Esc
  useEscapeDismiss(true, onClose, ESCAPE_PRIORITY.modal);

  const leftVersion = versions.find((v) => v.id === leftId);
  const rightVersion = versions.find((v) => v.id === rightId);

  // Issues by version
  const leftIssues = useMemo(() => {
    if (leftId === "before") return [];
    return issues.filter((i) => i.versionId === leftId && i.pagePath === route);
  }, [issues, leftId, route]);

  const rightIssues = useMemo(() => {
    return issues.filter((i) => i.versionId === rightId && i.pagePath === route);
  }, [issues, rightId, route]);

  const leftTextEdits = useMemo(() => {
    if (leftId === "before") return [];
    return textEdits.filter((e) => e.version_key === leftId && e.page_path === route);
  }, [textEdits, leftId, route]);

  const rightTextEdits = useMemo(() => {
    return textEdits.filter((e) => e.version_key === rightId && e.page_path === route);
  }, [textEdits, rightId, route]);

  // Synchronized scroll listeners
  useEffect(() => {
    const leftEl = leftPaneRef.current;
    const rightEl = rightPaneRef.current;
    if (!leftEl || !rightEl || !syncScroll) return;

    const handleLeftScroll = () => {
      if (isSyncing.current) return;
      isSyncing.current = true;
      const scrollRatio = leftEl.scrollTop / (leftEl.scrollHeight - leftEl.clientHeight || 1);
      rightEl.scrollTop = scrollRatio * (rightEl.scrollHeight - rightEl.clientHeight);
      requestAnimationFrame(() => {
        isSyncing.current = false;
      });
    };

    const handleRightScroll = () => {
      if (isSyncing.current) return;
      isSyncing.current = true;
      const scrollRatio = rightEl.scrollTop / (rightEl.scrollHeight - rightEl.clientHeight || 1);
      leftEl.scrollTop = scrollRatio * (leftEl.scrollHeight - leftEl.clientHeight);
      requestAnimationFrame(() => {
        isSyncing.current = false;
      });
    };

    leftEl.addEventListener("scroll", handleLeftScroll, { passive: true });
    rightEl.addEventListener("scroll", handleRightScroll, { passive: true });

    return () => {
      leftEl.removeEventListener("scroll", handleLeftScroll);
      rightEl.removeEventListener("scroll", handleRightScroll);
    };
  }, [syncScroll, mode]);

  // Stats
  const leftDoneCount = leftIssues.filter((i) => i.status === "done").length;
  const rightDoneCount = rightIssues.filter((i) => i.status === "done").length;

  return (
    <div className="compare-split-container" role="region" aria-label="Side-by-side compare view">
      {/* Top Compare Bar */}
      <header className="compare-split-header">
        <div className="compare-header-left">
          <div className="compare-brand-badge">
            <GitCompareArrows size={18} />
            <span>Side-by-Side Compare</span>
          </div>

          <div className="compare-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "split"}
              className={`compare-mode-tab ${mode === "split" ? "is-active" : ""}`}
              onClick={() => setMode("split")}
            >
              <Eye size={14} />
              <span>Split Canvas</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "proposals"}
              className={`compare-mode-tab ${mode === "proposals" ? "is-active" : ""}`}
              onClick={() => setMode("proposals")}
            >
              <ArrowRight size={14} />
              <span>Text Proposals Diff ({textEdits.length})</span>
            </button>
          </div>
        </div>

        {/* Center: Version Selectors & Sync Button */}
        <div className="compare-header-center">
          <div className="compare-version-picker is-left">
            <label htmlFor="compare-left-select">Left</label>
            <select
              id="compare-left-select"
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
            >
              <option value="before">Before (Original Clean Site)</option>
              {versions.map((v) => (
                <option key={v.id} value={v.id} disabled={v.id === rightId}>
                  V{v.ordinal} — {v.title} {v.isCurrent ? "(Current)" : ""}
                </option>
              ))}
            </select>
          </div>

          <span className="compare-vs-badge">VS</span>

          <div className="compare-version-picker is-right">
            <label htmlFor="compare-right-select">Right</label>
            <select
              id="compare-right-select"
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id} disabled={v.id === leftId}>
                  V{v.ordinal} — {v.title} {v.isCurrent ? "(Current)" : ""}
                </option>
              ))}
            </select>
          </div>

          {mode === "split" && (
            <button
              type="button"
              className={`compare-sync-btn ${syncScroll ? "is-active" : ""}`}
              onClick={() => setSyncScroll((val) => !val)}
              title={syncScroll ? "Synchronized scrolling is enabled" : "Independent scrolling"}
            >
              {syncScroll ? <Link2 size={14} /> : <Unlink2 size={14} />}
              <span>Sync Scroll: {syncScroll ? "ON" : "OFF"}</span>
            </button>
          )}
        </div>

        {/* Right: Exit Compare */}
        <div className="compare-header-right">
          <button
            type="button"
            className="compare-exit-btn"
            onClick={onClose}
            aria-label="Exit compare mode"
          >
            <X size={15} />
            <span>Exit Compare</span>
            <kbd>Esc</kbd>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {mode === "split" ? (
        <div className="compare-split-body">
          {/* Left Pane */}
          <section className="compare-pane is-left" aria-label="Left Version Comparison Pane">
            <div className="compare-pane-header">
              <div className="compare-pane-title">
                <span className="compare-pane-dot" />
                <span>
                  {leftId === "before"
                    ? "Before · Original Website (Clean Baseline)"
                    : `V${leftVersion?.ordinal || "1"} — ${leftVersion?.title || "Version 1"}`}
                </span>
              </div>
              <div className="compare-pane-badges">
                {leftId !== "before" ? (
                  <>
                    <span className="compare-badge is-open">
                      {leftIssues.length - leftDoneCount} open
                    </span>
                    <span className="compare-badge is-done">
                      <Check size={11} className="inline mr-1" />
                      {leftDoneCount} resolved
                    </span>
                  </>
                ) : (
                  <span className="compare-badge">Baseline</span>
                )}
              </div>
            </div>

            <div ref={leftPaneRef} className="compare-pane-viewport">
              <div className="compare-viewport-inner">
                <ProxyPreview
                  key={`compare-left-${leftId}`}
                  mode="inspect"
                  activeTool="select"
                  projectId={projectId}
                  websiteUrl={websiteUrl}
                  name={projectName}
                  pagePath={route}
                  onNavigate={onNavigate}
                  selectedIssueId={null}
                  focusRequest={0}
                  textEdits={leftTextEdits}
                  width={1024}
                  availableWidth={720}
                  height={900}
                >
                  {leftId !== "before" && (
                    <CommentLayer
                      placing={false}
                      drawing={false}
                      issues={leftIssues}
                      selectedId={null}
                      onPlace={() => {}}
                      onSelect={(id) => {
                        const target = leftIssues.find((i) => i.id === id);
                        if (target) onOpenIssue(target);
                      }}
                      onOpenIssue={(id) => {
                        const target = leftIssues.find((i) => i.id === id);
                        if (target) onOpenIssue(target);
                      }}
                    />
                  )}
                </ProxyPreview>
              </div>
            </div>
          </section>

          {/* Center Visual Divider */}
          <div className="compare-split-divider" aria-hidden="true">
            <div className="compare-divider-handle">
              <GitCompareArrows size={14} />
            </div>
          </div>

          {/* Right Pane */}
          <section className="compare-pane is-right" aria-label="Right Version Comparison Pane">
            <div className="compare-pane-header">
              <div className="compare-pane-title">
                <span className="compare-pane-dot" />
                <span>
                  V{rightVersion?.ordinal || "2"} — {rightVersion?.title || "Current Review"}
                </span>
                {rightVersion?.isCurrent && (
                  <span className="text-[10px] font-bold text-violet-700 bg-violet-100 px-2 py-0.5 rounded-full">
                    Current
                  </span>
                )}
              </div>
              <div className="compare-pane-badges">
                <span className="compare-badge is-open">
                  {rightIssues.length - rightDoneCount} open
                </span>
                <span className="compare-badge is-done">
                  <Check size={11} className="inline mr-1" />
                  {rightDoneCount} resolved
                </span>
              </div>
            </div>

            <div ref={rightPaneRef} className="compare-pane-viewport">
              <div className="compare-viewport-inner">
                <ProxyPreview
                  key={`compare-right-${rightId}`}
                  mode="inspect"
                  activeTool="select"
                  projectId={projectId}
                  websiteUrl={websiteUrl}
                  name={projectName}
                  pagePath={route}
                  onNavigate={onNavigate}
                  selectedIssueId={null}
                  focusRequest={0}
                  textEdits={rightTextEdits}
                  width={1024}
                  availableWidth={720}
                  height={900}
                >
                  <CommentLayer
                    placing={false}
                    drawing={false}
                    issues={rightIssues}
                    selectedId={null}
                    onPlace={() => {}}
                    onSelect={(id) => {
                      const target = rightIssues.find((i) => i.id === id);
                      if (target) onOpenIssue(target);
                    }}
                    onOpenIssue={(id) => {
                      const target = rightIssues.find((i) => i.id === id);
                      if (target) onOpenIssue(target);
                    }}
                  />
                </ProxyPreview>
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* Text Proposals Diff View */
        <div className="compare-proposals-container">
          <div className="compare-proposals-header">
            <h3>Before / After Text Proposals</h3>
            <p>
              Compare inline text edits proposed across reviews on page <code>{route}</code>.
            </p>
          </div>

          {textEdits.length > 0 ? (
            <div className="compare-proposal-grid">
              {textEdits.map((edit) => (
                <article key={edit.id} className="compare-proposal-diff-card">
                  <header className="compare-diff-card-header">
                    <span>
                      Selector: <code>{edit.selector}</code>
                    </span>
                    <span className="text-slate-500 font-normal">
                      Page: <strong>{edit.page_path}</strong>
                    </span>
                  </header>
                  <div className="compare-diff-columns">
                    <div className="compare-diff-col is-before">
                      <label>Before (Original Text)</label>
                      <p>{edit.before_text}</p>
                    </div>
                    <div className="compare-diff-col is-after">
                      <label>After (Proposed Edit)</label>
                      <p>{edit.after_text}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="compare-diff-empty">
              <MessageSquare size={36} className="mx-auto mb-3 opacity-30" />
              <p>No inline text proposals saved yet on this page.</p>
              <p className="text-xs text-slate-400 mt-1">
                Use the "Edit Copy" tool on the canvas to propose text changes.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
