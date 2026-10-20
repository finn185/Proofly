import { useState, useRef, useEffect, useMemo } from "react";
import {
  GitCompareArrows,
  Link2,
  Unlink2,
  X,
  MessageSquare,
  Check,
  LayoutGrid,
  FileEdit,
  ChevronDown,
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
    <div className="compare-split-container" role="region" aria-label="So sánh phiên bản song song">
      {/* Top Compare Bar - Modernized & Human-Friendly */}
      <header className="compare-split-header">
        {/* Left: Mode Title & View Tabs */}
        <div className="compare-header-left">
          <div className="compare-brand-badge">
            <div className="compare-brand-icon">
              <GitCompareArrows size={16} />
            </div>
            <span className="compare-brand-text">So sánh phiên bản</span>
          </div>

          <div className="compare-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "split"}
              className={`compare-mode-tab ${mode === "split" ? "is-active" : ""}`}
              onClick={() => setMode("split")}
            >
              <LayoutGrid size={14} />
              <span>Giao diện song song</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "proposals"}
              className={`compare-mode-tab ${mode === "proposals" ? "is-active" : ""}`}
              onClick={() => setMode("proposals")}
            >
              <FileEdit size={14} />
              <span>Văn bản sửa đổi {textEdits.length > 0 && <span className="compare-tab-count">{textEdits.length}</span>}</span>
            </button>
          </div>
        </div>

        {/* Center: Clean Comparison Selector Widget */}
        <div className="compare-header-center">
          <div className="compare-selector-widget">
            {/* Left Selection */}
            <div className="compare-pill is-left">
              <span className="compare-dot is-blue" />
              <span className="compare-pill-label">Bên trái:</span>
              <div className="compare-select-wrapper">
                <select
                  id="compare-left-select"
                  aria-label="Chọn phiên bản bên trái"
                  value={leftId}
                  onChange={(e) => setLeftId(e.target.value)}
                >
                  <option value="before">Bản gốc (Chưa chỉnh sửa)</option>
                  {versions.map((v) => (
                    <option key={v.id} value={v.id} disabled={v.id === rightId}>
                      V{v.ordinal} — {v.title} {v.isCurrent ? "(Hiện tại)" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} className="compare-select-arrow" />
              </div>
            </div>

            <div className="compare-vs-divider">
              <span>⟷</span>
            </div>

            {/* Right Selection */}
            <div className="compare-pill is-right">
              <span className="compare-dot is-purple" />
              <span className="compare-pill-label">Bên phải:</span>
              <div className="compare-select-wrapper">
                <select
                  id="compare-right-select"
                  aria-label="Chọn phiên bản bên phải"
                  value={rightId}
                  onChange={(e) => setRightId(e.target.value)}
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.id} disabled={v.id === leftId}>
                      V{v.ordinal} — {v.title} {v.isCurrent ? "(Hiện tại)" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} className="compare-select-arrow" />
              </div>
            </div>

            {/* Sync Scroll Switch Button */}
            {mode === "split" && (
              <>
                <div className="compare-pill-separator" />
                <button
                  type="button"
                  className={`compare-sync-toggle ${syncScroll ? "is-active" : ""}`}
                  onClick={() => setSyncScroll((val) => !val)}
                  title={syncScroll ? "Đang bật cuộn đồng bộ 2 màn hình" : "Cuộn riêng biệt từng màn hình"}
                >
                  {syncScroll ? <Link2 size={13} /> : <Unlink2 size={13} />}
                  <span>{syncScroll ? "Cuộn đồng bộ" : "Cuộn riêng lẻ"}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Right: Exit Action Button */}
        <div className="compare-header-right">
          <button
            type="button"
            className="compare-exit-btn"
            onClick={onClose}
            aria-label="Thoát chế độ so sánh"
            title="Thoát chế độ so sánh (Phím Esc)"
          >
            <X size={15} />
            <span>Thoát</span>
            <kbd>Esc</kbd>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {mode === "split" ? (
        <div className="compare-split-body">
          {/* Left Comparison Pane */}
          <section className="compare-pane is-left" aria-label="Màn hình so sánh bên trái">
            <div className="compare-pane-header">
              <div className="compare-pane-title">
                <span className="compare-dot is-blue" />
                <span className="compare-pane-name">
                  {leftId === "before"
                    ? "Bản gốc website (Chưa chỉnh sửa / Baseline)"
                    : `V${leftVersion?.ordinal || "1"} — ${leftVersion?.title || "Phiên bản 1"}`}
                </span>
              </div>
              <div className="compare-pane-badges">
                {leftId !== "before" ? (
                  <>
                    <span className="compare-stat-badge is-open">
                      {leftIssues.length - leftDoneCount} góp ý mở
                    </span>
                    {leftDoneCount > 0 && (
                      <span className="compare-stat-badge is-done">
                        <Check size={11} className="inline mr-1" />
                        {leftDoneCount} đã xử lý
                      </span>
                    )}
                  </>
                ) : (
                  <span className="compare-stat-badge is-neutral">Bản gốc sạch</span>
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

          {/* Center Visual Divider Handle */}
          <div className="compare-split-divider" aria-hidden="true">
            <div className="compare-divider-handle">
              <span>⟷</span>
            </div>
          </div>

          {/* Right Comparison Pane */}
          <section className="compare-pane is-right" aria-label="Màn hình so sánh bên phải">
            <div className="compare-pane-header">
              <div className="compare-pane-title">
                <span className="compare-dot is-purple" />
                <span className="compare-pane-name">
                  V{rightVersion?.ordinal || "1"} — {rightVersion?.title || "Bản đang xem xét"}
                </span>
                {rightVersion?.isCurrent && (
                  <span className="compare-tag-current">
                    Đang xem
                  </span>
                )}
              </div>
              <div className="compare-pane-badges">
                <span className="compare-stat-badge is-open">
                  {rightIssues.length - rightDoneCount} góp ý mở
                </span>
                {rightDoneCount > 0 && (
                  <span className="compare-stat-badge is-done">
                    <Check size={11} className="inline mr-1" />
                    {rightDoneCount} đã xử lý
                  </span>
                )}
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
        /* Text Proposals Diff View - Cleaned up */
        <div className="compare-proposals-container">
          <div className="compare-proposals-header">
            <div>
              <h3>Đối chiếu các đoạn văn bản đã sửa</h3>
              <p>
                So sánh nội dung văn bản gốc với nội dung được đề xuất sửa đổi trên trang <code>{route}</code>.
              </p>
            </div>
          </div>

          {textEdits.length > 0 ? (
            <div className="compare-proposal-grid">
              {textEdits.map((edit) => (
                <article key={edit.id} className="compare-proposal-diff-card">
                  <header className="compare-diff-card-header">
                    <span className="compare-diff-selector">
                      Vị trí: <code>{edit.selector}</code>
                    </span>
                    <span className="compare-diff-page">
                      Trang: <strong>{edit.page_path}</strong>
                    </span>
                  </header>
                  <div className="compare-diff-columns">
                    <div className="compare-diff-col is-before">
                      <div className="compare-diff-col-tag">Văn bản gốc (Trước)</div>
                      <p>{edit.before_text}</p>
                    </div>
                    <div className="compare-diff-col is-after">
                      <div className="compare-diff-col-tag">Nội dung đề xuất mới (Sau)</div>
                      <p>{edit.after_text}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="compare-diff-empty">
              <MessageSquare size={40} className="mx-auto mb-3 opacity-30 text-slate-400" />
              <h4>Chưa có đề xuất sửa văn bản nào</h4>
              <p>
                Để sửa trực tiếp văn bản trên trang web, hãy chuyển sang chế độ xem web và chọn công cụ <strong>"Edit Copy"</strong> trên thanh công cụ dưới.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
