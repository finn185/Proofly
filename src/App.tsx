import { useEffect, useMemo, useState } from "react";
import { X, PanelLeftClose } from "lucide-react";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/menu";
import ReviewHeader from "@/review/ReviewHeader";
import EdgeTabs from "@/review/EdgeTabs";
import ToolPalette from "@/review/ToolPalette";
import DemoSite from "@/review/DemoSite";
import {
  ActivityPanel,
  ChangesPanel,
  FeedbackPanel,
  PagesPanel,
  VersionsPanel,
} from "@/review/panels";
import { ACTIVITY, CHANGES, DEMO_PAGES, ISSUES, PARTICIPANTS, VERSIONS } from "@/review/mockData";
import type {
  AppMode,
  CompareSelection,
  DemoRoute,
  PanelTab,
  ReviewVersion,
  ToolId,
  ViewportPresetId,
} from "@/review/types";

const PANEL_TITLES: Record<PanelTab, string> = {
  tools: "Tools",
  feedback: "Feedback",
  changes: "Changes",
  versions: "Versions",
  pages: "Pages",
  activity: "Activity",
};

type UndoOp = { kind: "viewport"; from: number; to: number };

const VIEWPORT_WIDTHS: Partial<Record<ViewportPresetId, number>> = {
  tablet: 820,
  mobile: 390,
};

function widthForPreset(preset: ViewportPresetId, customWidth: number, canvasWidth: number): number {
  if (preset === "custom") return customWidth;
  if (preset === "desktop") return canvasWidth;
  return VIEWPORT_WIDTHS[preset] ?? customWidth;
}

export default function App() {
  const [mode, setMode] = useState<AppMode>("inspect");
  const [activePanel, setActivePanel] = useState<PanelTab | null>(null);
  const [activeTool, setActiveTool] = useState<ToolId | null>("select");
  const [route, setRoute] = useState<DemoRoute>("/");
  const [selectedVersionId, setSelectedVersionId] = useState(
    VERSIONS.find((v) => v.isCurrent)?.id ?? VERSIONS[0].id,
  );
  const [viewportPreset, setViewportPreset] = useState<ViewportPresetId>("desktop");
  const [customWidth, setCustomWidth] = useState(1024);
  const [canvasWidth, setCanvasWidth] = useState(1440);
  const [compare, setCompare] = useState<CompareSelection | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<"loading" | "live">("loading");
  const [undoStack, setUndoStack] = useState<UndoOp[]>([]);
  const [redoStack, setRedoStack] = useState<UndoOp[]>([]);

  /* Mô phỏng kết nối: sau 1.2s chuyển sang Live — đúng tinh thần demo, không báo backend thật. */
  useEffect(() => {
    const t = window.setTimeout(() => setConnectionStatus("live"), 1200);
    return () => window.clearTimeout(t);
  }, []);

  const selectedVersion: ReviewVersion =
    VERSIONS.find((v) => v.id === selectedVersionId) ?? VERSIONS[0];
  const isHistory = !selectedVersion.isCurrent;

  const canvasTargetWidth = widthForPreset(viewportPreset, customWidth, canvasWidth);

  /* Theo dõi bề rộng canvas thật để scale viewport demo (narrow hơn canvas thì thu nhỏ). */
  useEffect(() => {
    const el = document.getElementById("canvas-area");
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) setCanvasWidth(Math.round(entry.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const issuesForVersion = useMemo(
    () => ISSUES.filter((i) => i.versionId === selectedVersionId),
    [selectedVersionId],
  );
  const changesForVersion = useMemo(
    () => CHANGES.filter((c) => c.versionId === selectedVersionId),
    [selectedVersionId],
  );

  const panelCounts = {
    feedback: issuesForVersion.length,
    changes: changesForVersion.length,
    versions: 0,
    pages: 0,
    activity: 0,
  };

  function handleSelectPanel(tab: PanelTab) {
    setActivePanel((prev) => (prev === tab ? null : tab));
  }

  function handleModeChange(m: AppMode) {
    setMode(m);
    if (m === "comment") setActivePanel((p) => p ?? "feedback");
    if (m === "browse") setActiveTool(null);
    if (m === "inspect") setActiveTool((t) => t ?? "select");
  }

  function handleViewportChange(preset: ViewportPresetId, width?: number) {
    const from = canvasTargetWidth;
    setViewportPreset(preset);
    if (preset === "custom" && width) setCustomWidth(width);
    const to = widthForPreset(preset, width ?? customWidth, canvasWidth);
    if (to !== from) {
      setUndoStack((s) => [...s.slice(-20), { kind: "viewport", from, to }]);
      setRedoStack([]);
    }
  }

  function handleUndo() {
    setUndoStack((stack) => {
      const last = stack[stack.length - 1];
      if (!last) return stack;
      setRedoStack((r) => [...r, { kind: "viewport", from: canvasTargetWidth, to: last.from }]);
      if (last.from === canvasWidth) {
        setViewportPreset("desktop");
      } else {
        const preset = (Object.entries(VIEWPORT_WIDTHS) as [ViewportPresetId, number][]).find(
          ([, w]) => w === last.from,
        );
        if (preset) {
          setViewportPreset(preset[0]);
        } else {
          setViewportPreset("custom");
          setCustomWidth(last.from);
        }
      }
      return stack.slice(0, -1);
    });
  }

  function handleRedo() {
    setRedoStack((stack) => {
      const last = stack[stack.length - 1];
      if (!last) return stack;
      handleViewportChangeNoHistory(last.to);
      return stack.slice(0, -1);
    });
  }

  function handleViewportChangeNoHistory(width: number) {
    if (width === canvasWidth) {
      setViewportPreset("desktop");
      return;
    }
    const preset = (Object.entries(VIEWPORT_WIDTHS) as [ViewportPresetId, number][]).find(
      ([, w]) => w === width,
    );
    if (preset) {
      setViewportPreset(preset[0]);
    } else {
      setViewportPreset("custom");
      setCustomWidth(width);
    }
  }

  /* Bàn phím cơ bản: 1..3 đổi mode, Escape đóng panel/popover của Radix tự xử lý. */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key === "1") setMode("browse");
      if (e.key === "2") setMode("inspect");
      if (e.key === "3") setMode("comment");
      if (e.key === "Escape") setActivePanel(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const canvasRatio = Math.min(1, (canvasWidth - 48) / canvasTargetWidth);

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col bg-zinc-50">
        <ReviewHeader
          projectName="Studio Shoes"
          route={route}
          mode={mode}
          onModeChange={handleModeChange}
          versions={VERSIONS}
          selectedVersionId={selectedVersionId}
          onSelectVersion={setSelectedVersionId}
          viewportPreset={viewportPreset}
          customWidth={customWidth}
          onViewportChange={handleViewportChange}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          participants={PARTICIPANTS}
          onCompareSelect={setCompare}
          compareSelection={compare}
          connectionStatus={connectionStatus}
        />

        {/* Vùng nội dung: canvas chiếm toàn bộ, panel nổi đè lên, không ép website hẹp lại */}
        <div className="relative flex-1 overflow-hidden" id="canvas-area">
          <div className="absolute inset-0 overflow-y-auto bg-white" data-demo-scroll>
            {connectionStatus === "loading" ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-zinc-500">
                <span className="size-8 animate-spin rounded-full border-2 border-zinc-200 border-t-indigo-600" />
                <p className="text-sm">Đang chuẩn bị bản xem trước website demo…</p>
              </div>
            ) : (
              <div
                style={{
                  width: canvasTargetWidth * canvasRatio + 48,
                  margin: "0 auto",
                  transition: "width 200ms ease",
                }}
                className={cn(isHistory && "pointer-events-none opacity-90")}
              >
                <DemoSite route={route} onNavigate={setRoute} />
              </div>
            )}
          </div>

          {/* Compare overlay */}
          {compare && connectionStatus === "live" && (
            <div className="absolute inset-x-0 top-0 z-20 border-b border-indigo-200 bg-indigo-50/95 px-4 py-2 shadow-sm">
              <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
                <p className="text-xs font-medium text-indigo-900">
                  So sánh <b>{compare.left}</b> ↔ <b>{compare.right}</b>
                  {compare.kind === "versions"
                    ? " — dữ liệu mẫu, không phải so sánh ảnh pixel."
                    : " — trước/sau của đề xuất (demo)."}
                </p>
                <button
                  type="button"
                  onClick={() => setCompare(null)}
                  className="rounded-md p-1 text-indigo-700 hover:bg-indigo-100"
                  aria-label="Đóng so sánh"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
          )}

          {/* Edge tabs + panel nổi */}
          <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-3 py-3">
            {activePanel && (
              <section
                className="pointer-events-auto flex h-full max-h-full w-80 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg"
                aria-label={`Panel ${PANEL_TITLES[activePanel]}`}
              >
                <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2">
                  <p className="text-sm font-semibold text-zinc-900">{PANEL_TITLES[activePanel]}</p>
                  <button
                    type="button"
                    onClick={() => setActivePanel(null)}
                    className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                    aria-label="Đóng panel"
                  >
                    <PanelLeftClose className="size-4" />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  {activePanel === "tools" && (
                    <ToolPalette activeTool={activeTool} onSelectTool={setActiveTool} />
                  )}
                  {activePanel === "feedback" && (
                    <FeedbackPanel
                      issues={issuesForVersion}
                      selectedIssueId={selectedIssueId}
                      onSelectIssue={setSelectedIssueId}
                    />
                  )}
                  {activePanel === "changes" && <ChangesPanel changes={changesForVersion} />}
                  {activePanel === "versions" && (
                    <VersionsPanel
                      versions={VERSIONS}
                      selectedVersionId={selectedVersionId}
                      onSelectVersion={setSelectedVersionId}
                    />
                  )}
                  {activePanel === "pages" && (
                    <PagesPanel
                      pages={DEMO_PAGES}
                      currentRoute={route}
                      onNavigate={(path) => setRoute(path as DemoRoute)}
                    />
                  )}
                  {activePanel === "activity" && <ActivityPanel events={ACTIVITY} />}
                </div>
              </section>
            )}
            <EdgeTabs active={activePanel} onSelect={handleSelectPanel} counts={panelCounts} />
          </div>

          {/* Mode hint */}
          {mode !== "browse" && connectionStatus === "live" && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-zinc-900/85 px-4 py-1.5 text-xs font-medium text-white shadow">
              {mode === "inspect"
                ? "Inspect (demo) — chọn phần tử hoặc khoanh vùng cần sửa"
                : "Comment (demo) — bấm vào chỗ cần góp ý để đặt pin"}
            </div>
          )}

          {/* History read-only banner */}
          {isHistory && connectionStatus === "live" && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 border-b border-amber-200 bg-amber-50/95 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
              Bản lịch sử — chỉ xem. Không thể tạo góp ý mới trên phiên bản đã đóng.
            </div>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}
