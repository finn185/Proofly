import { useState, useRef, useEffect, useMemo } from "react";
import {
  Link2,
  Unlink2,
  X,
  MessageSquare,
  Columns2,
  FileText,
  ChevronDown,
  ArrowRight,
  Crosshair,
} from "lucide-react";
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

type DiffToken = {
  type: "equal" | "del" | "ins";
  text: string;
};

function tokenizeWords(text: string): string[] {
  return text.match(/\S+|\s+/g) || [];
}

function computeWordDiff(beforeText: string, afterText: string): DiffToken[] {
  if (beforeText === afterText) {
    return [{ type: "equal", text: beforeText }];
  }
  const a = tokenizeWords(beforeText);
  const b = tokenizeWords(afterText);

  if (a.length * b.length > 160_000) {
    return [
      ...(beforeText ? [{ type: "del" as const, text: beforeText }] : []),
      ...(afterText ? [{ type: "ins" as const, text: afterText }] : []),
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ type: "equal", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "del", text: a[i] });
      i++;
    } else {
      raw.push({ type: "ins", text: b[j] });
      j++;
    }
  }
  while (i < m) {
    raw.push({ type: "del", text: a[i++] });
  }
  while (j < n) {
    raw.push({ type: "ins", text: b[j++] });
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

function describeSelector(selector: string): string {
  const parts = selector.split(">").map((s) => s.trim());
  const last = parts[parts.length - 1] || "";
  const tag = last.split(":")[0]?.toLowerCase() || "";
  if (tag === "a") return "Liên kết (Link)";
  if (/^h[1-6]$/.test(tag)) return "Tiêu đề";
  if (tag === "button") return "Nút bấm";
  if (tag === "li") return "Mục danh sách";
  return "Đoạn văn bản";
}

function formatVersionLabel(v: ReviewVersion): string {
  const rawTitle = (v.title || "").trim();
  const isDefaultTitle =
    !rawTitle ||
    /^version\s*\d+$/i.test(rawTitle) ||
    /^v\d+$/i.test(rawTitle) ||
    /^phiên bản\s*\d+$/i.test(rawTitle);

  const base = isDefaultTitle ? `Phiên bản ${v.ordinal}` : `V${v.ordinal} · ${rawTitle}`;
  return v.isCurrent ? `${base} (Hiện tại)` : base;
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
  const [mode, setMode] = useState<"split" | "proposals">(
    selection.kind === "proposal" ? "proposals" : "split"
  );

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

  // Interactive Text Diff state
  const pageTextEdits = useMemo(() => {
    const onCurrentRoute = textEdits.filter((e) => e.page_path === route);
    return onCurrentRoute.length > 0 ? onCurrentRoute : textEdits;
  }, [textEdits, route]);

  const [activeEditId, setActiveEditId] = useState<string | null>(() => pageTextEdits[0]?.id || null);
  const [scrollSeq, setScrollSeq] = useState(1);
  const [previewShowAfter, setPreviewShowAfter] = useState(true);

  useEffect(() => {
    if (pageTextEdits.length > 0 && (!activeEditId || !pageTextEdits.some((e) => e.id === activeEditId))) {
      setActiveEditId(pageTextEdits[0].id);
    }
  }, [pageTextEdits, activeEditId]);

  const activeEdit = useMemo(
    () => pageTextEdits.find((e) => e.id === activeEditId) || pageTextEdits[0] || null,
    [pageTextEdits, activeEditId]
  );

  const highlightSelectors = useMemo(
    () => pageTextEdits.map((e) => e.selector),
    [pageTextEdits]
  );

  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const isSyncing = useRef(false);

  useEscapeDismiss(true, onClose, ESCAPE_PRIORITY.modal);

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

  return (
    <div className="compare-split-container" role="region" aria-label="So sánh phiên bản">
      {/* Single Clean Monochrome Toolbar */}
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
              <Columns2 size={14} />
              <span>Xem 2 màn hình</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "proposals"}
              className={`compare-mode-tab ${mode === "proposals" ? "is-active" : ""}`}
              onClick={() => setMode("proposals")}
            >
              <FileText size={14} />
              <span>
                Chữ đã sửa{textEdits.length > 0 ? ` (${textEdits.length})` : ""}
              </span>
            </button>
          </div>
        </div>

        {/* Center: Context Controls */}
        <div className="compare-header-center">
          {mode === "split" ? (
            <div className="compare-selector-bar">
              <label className="compare-select-group" htmlFor="compare-left-select">
                <span className="compare-select-label">Màn hình trái</span>
                <div className="compare-select-box">
                  <select
                    id="compare-left-select"
                    aria-label="Chọn phiên bản màn hình trái"
                    value={leftId}
                    onChange={(e) => setLeftId(e.target.value)}
                  >
                    <option value="before">Bản gốc (Chưa sửa)</option>
                    {versions.map((v) => (
                      <option key={v.id} value={v.id} disabled={v.id === rightId}>
                        {formatVersionLabel(v)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} className="compare-select-chevron" />
                </div>
              </label>

              <span className="compare-arrow-divider" aria-hidden="true">
                <ArrowRight size={14} />
              </span>

              <label className="compare-select-group" htmlFor="compare-right-select">
                <span className="compare-select-label">Màn hình phải</span>
                <div className="compare-select-box">
                  <select
                    id="compare-right-select"
                    aria-label="Chọn phiên bản màn hình phải"
                    value={rightId}
                    onChange={(e) => setRightId(e.target.value)}
                  >
                    {versions.map((v) => (
                      <option key={v.id} value={v.id} disabled={v.id === leftId}>
                        {formatVersionLabel(v)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} className="compare-select-chevron" />
                </div>
              </label>
            </div>
          ) : (
            <div className="compare-preview-switch">
              <span className="compare-select-label">Xem trên trang web:</span>
              <div className="compare-mode-tabs" role="group" aria-label="Chế độ hiển thị chữ trên web">
                <button
                  type="button"
                  className={`compare-mode-tab ${previewShowAfter ? "is-active" : ""}`}
                  onClick={() => setPreviewShowAfter(true)}
                >
                  <span>Bản mới (Sau khi sửa)</span>
                </button>
                <button
                  type="button"
                  className={`compare-mode-tab ${!previewShowAfter ? "is-active" : ""}`}
                  onClick={() => setPreviewShowAfter(false)}
                >
                  <span>Bản gốc (Trước khi sửa)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sync Scroll & Close */}
        <div className="compare-header-right">
          {mode === "split" && (
            <button
              type="button"
              className={`compare-sync-btn ${syncScroll ? "is-active" : ""}`}
              onClick={() => setSyncScroll((val) => !val)}
              aria-pressed={syncScroll}
              title={syncScroll ? "Đang bật cuộn đồng bộ 2 màn hình" : "Đang tắt cuộn đồng bộ"}
            >
              {syncScroll ? <Link2 size={14} /> : <Unlink2 size={14} />}
              <span>Cuộn cùng nhau</span>
            </button>
          )}

          <button
            type="button"
            className="compare-close-btn"
            onClick={onClose}
            aria-label="Đóng chế độ so sánh"
            title="Đóng chế độ so sánh (Esc)"
          >
            <X size={15} />
            <span>Đóng</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {mode === "split" ? (
        <div className="compare-split-body">
          {/* Left Comparison Pane */}
          <section className="compare-pane is-left" aria-label="Màn hình bên trái">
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

          {/* Right Comparison Pane */}
          <section className="compare-pane is-right" aria-label="Màn hình bên phải">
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
        /* Interactive Website + Word-by-Word Diff Workspace */
        <div className="compare-proposals-workspace">
          {/* Left Sidebar: Word-by-Word Diff Cards */}
          <aside className="compare-proposals-sidebar" aria-label="Danh sách các đoạn chữ đã sửa">
            <div className="compare-sidebar-header">
              <div>
                <h3>Chữ đã sửa ({pageTextEdits.length})</h3>
                <p>Bấm vào từng mục để định vị trên website và xem từ thay đổi</p>
              </div>
            </div>

            {pageTextEdits.length > 0 ? (
              <div className="compare-diff-list">
                {pageTextEdits.map((edit, idx) => {
                  const isSelected = activeEdit?.id === edit.id;
                  const diffTokens = computeWordDiff(edit.before_text, edit.after_text);
                  return (
                    <button
                      type="button"
                      key={edit.id}
                      className={`compare-diff-card ${isSelected ? "is-selected" : ""}`}
                      onClick={() => {
                        setActiveEditId(edit.id);
                        setScrollSeq((s) => s + 1);
                      }}
                    >
                      <div className="compare-diff-card-top">
                        <div className="compare-diff-card-title">
                          <span className="compare-diff-index">#{idx + 1}</span>
                          <span className="compare-diff-element">{describeSelector(edit.selector)}</span>
                        </div>
                        <span className="compare-diff-locate">
                          <Crosshair size={12} />
                          <span>{isSelected ? "Đang chọn" : "Định vị"}</span>
                        </span>
                      </div>

                      {/* Inline Word-by-Word Diff */}
                      <div className="compare-word-diff" aria-label="So sánh từng từ">
                        {diffTokens.map((token, tokenIdx) => {
                          if (token.type === "del") {
                            return (
                              <del key={tokenIdx} className="diff-word-del">
                                {token.text}
                              </del>
                            );
                          }
                          if (token.type === "ins") {
                            return (
                              <ins key={tokenIdx} className="diff-word-ins">
                                {token.text}
                              </ins>
                            );
                          }
                          return <span key={tokenIdx}>{token.text}</span>;
                        })}
                      </div>

                      {/* Clean Before / After summary */}
                      <div className="compare-diff-pair">
                        <div className="compare-diff-row is-before">
                          <span className="compare-diff-badge">Gốc</span>
                          <span className="compare-diff-text">{edit.before_text}</span>
                        </div>
                        <div className="compare-diff-row is-after">
                          <span className="compare-diff-badge">Mới</span>
                          <span className="compare-diff-text">{edit.after_text}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="compare-diff-empty">
                <MessageSquare size={32} className="mx-auto mb-2.5 opacity-30 text-zinc-400" />
                <h4>Chưa có chữ nào được sửa</h4>
                <p>
                  Chọn công cụ <strong>Edit Copy (T)</strong> ở thanh dưới cùng và bấm vào chữ trên web để sửa trực tiếp.
                </p>
              </div>
            )}
          </aside>

          {/* Right Live Website Canvas with Highlighted Element */}
          <section className="compare-proposals-canvas" aria-label="Website hiển thị vị trí chữ đã sửa">
            <div className="compare-pane-viewport">
              <div className="compare-viewport-inner">
                <ProxyPreview
                  key={`compare-proposals-preview`}
                  mode="inspect"
                  activeTool="select"
                  projectId={projectId}
                  websiteUrl={websiteUrl}
                  name={projectName}
                  pagePath={route}
                  onNavigate={onNavigate}
                  selectedIssueId={null}
                  focusRequest={0}
                  textEdits={previewShowAfter ? pageTextEdits : []}
                  highlightSelectors={highlightSelectors}
                  activeHighlightSelector={activeEdit?.selector || null}
                  highlightScrollSeq={scrollSeq}
                  width={1024}
                  availableWidth={880}
                  height={900}
                />
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
