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

        {/* Center: Aligned Left vs Right Version Selectors */}
        <div className="compare-header-center">
          {mode === "split" && (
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
        /* Text Proposals Diff View */
        <div className="compare-proposals-container">
          <div className="compare-proposals-header">
            <h3>Các đoạn chữ đã sửa trên trang</h3>
            <p>Đối chiếu nội dung gốc và nội dung mới đã chỉnh sửa.</p>
          </div>

          {textEdits.length > 0 ? (
            <div className="compare-proposal-grid">
              {textEdits.map((edit, idx) => (
                <article key={edit.id} className="compare-proposal-diff-card">
                  <header className="compare-diff-card-header">
                    <span>Mục sửa #{idx + 1}</span>
                    <span className="compare-diff-page">Trang: {edit.page_path}</span>
                  </header>
                  <div className="compare-diff-columns">
                    <div className="compare-diff-col is-before">
                      <div className="compare-diff-col-tag">Trước khi sửa</div>
                      <p>{edit.before_text}</p>
                    </div>
                    <div className="compare-diff-col is-after">
                      <div className="compare-diff-col-tag">Sau khi sửa</div>
                      <p>{edit.after_text}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="compare-diff-empty">
              <MessageSquare size={36} className="mx-auto mb-3 opacity-30 text-zinc-400" />
              <h4>Chưa có nội dung chữ nào được sửa</h4>
              <p>
                Sử dụng công cụ <strong>Edit Copy (T)</strong> ở thanh công cụ phía dưới để bấm vào chữ trên website và sửa trực tiếp.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
