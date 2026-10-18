import { Monitor, Tablet, Smartphone, Undo2, Redo2, GitCompareArrows, ChevronDown, Eye, History, Plus } from "lucide-react";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import logoImg from "@/assets/logo.png";
import type { CompareSelection, ReviewVersion, ViewportPresetId } from "@/review/types";
import type { ReviewHeaderProps } from "./ReviewHeader";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/menu";
const VERSION_STATE_LABEL: Record<ReviewVersion["state"], string> = {
  draft: "Nháp",
  "in-review": "Đang review",
  closed: "Đã đóng",
  archived: "Lưu trữ",
};


export interface ProjectControlsProps {
  projectName: string;
  onResetToDemo?: () => void;
  isCustomProject?: boolean;
  onOpenNewProject: () => void;
}

export function ProjectControls({
  projectName,
  onResetToDemo,
  isCustomProject,
  onOpenNewProject,
}: ProjectControlsProps) {
  const openingProject = useRef(false);
  return (
    <div className="header-project">
      {/* Logo and Project Switcher */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onResetToDemo}
          aria-label="Về dự án demo"
          className="header-brand cursor-pointer"
        >
          <img
            src={logoImg}
            alt="Proofly"
            className="h-7 w-auto object-contain cursor-pointer transition-opacity hover:opacity-90"
            title="Proofly — Bấm để quay về trang chủ demo"
          />
        </button>
        <span className="hidden text-zinc-300 sm:inline">/</span>

        {/* Project Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1 rounded-md px-1.5 py-1 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 transition-colors cursor-pointer">
            <span className="max-w-[8rem] sm:max-w-[10rem] truncate">{projectName}</span>
            <ChevronDown className="size-3 text-zinc-400" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64" onCloseAutoFocus={(event) => { if (openingProject.current) { event.preventDefault(); openingProject.current = false; } }}>
            <DropdownMenuLabel>Dự án hiện tại</DropdownMenuLabel>
            <DropdownMenuItem
              onSelect={onResetToDemo}
              className={cn(!isCustomProject && "bg-indigo-50 text-indigo-700 font-medium cursor-pointer")}
            >
              👠 Studio Shoes (Demo mặc định)
            </DropdownMenuItem>
            {isCustomProject && (
              <DropdownMenuItem className="bg-indigo-50 text-indigo-700 font-medium cursor-pointer">
                🌐 {projectName} (Tùy chỉnh)
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => { openingProject.current = true; onOpenNewProject(); }}
              className="text-indigo-600 font-medium hover:bg-indigo-50 cursor-pointer"
            >
              <Plus className="size-4" />
              Tạo dự án mới (Nhập URL)...
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export interface VersionControlProps {
  compact?: boolean;
  versions: ReviewVersion[];
  selectedVersionId: string;
  onSelectVersion: (id: string) => void;
}

export function VersionControl({
  compact = false,
  versions,
  selectedVersionId,
  onSelectVersion,
}: VersionControlProps) {
  const selectedVersion = versions.find((v) => v.id === selectedVersionId) ?? versions[0];
  const isHistory = !selectedVersion.isCurrent;

  return (
    <div className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "shrink-0 flex items-center gap-1.5 rounded-[9px] px-2.5 text-xs font-medium transition-colors cursor-pointer outline-none",
            compact ? "h-[36px]" : "py-1 shadow-2xs border",
            isHistory
              ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              : compact
                ? "border-transparent bg-transparent text-zinc-700 hover:bg-zinc-100/80"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50",
          )}
        >
          {isHistory ? <History className="size-3.5 text-amber-600" /> : <Eye className="size-3.5 text-zinc-500" />}
          <span className="font-semibold text-zinc-900">
            {selectedVersion.title.split("—")[0].trim()}
          </span>
          <span className={cn("text-zinc-500 font-normal max-w-[150px] truncate", compact ? "hidden" : "hidden sm:inline")}>
            {selectedVersion.title.split("—")[1]}
          </span>
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[10px] font-semibold",
              isHistory ? "bg-amber-200/70 text-amber-900" : "bg-emerald-100 text-emerald-700",
            )}
          >
            {isHistory ? "History" : "Current"}
          </span>
          <ChevronDown className="size-3 text-zinc-400" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" className="w-80 mb-1">
          <DropdownMenuLabel>Phiên bản review</DropdownMenuLabel>
          {versions.map((v) => (
            <DropdownMenuItem
              key={v.id}
              onSelect={() => onSelectVersion(v.id)}
              className={cn("flex-col items-start gap-0.5 cursor-pointer", v.id === selectedVersionId && "bg-zinc-50")}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-medium text-zinc-900">
                  {v.title.split("—")[0].trim()}
                  <span className="ml-1.5 font-normal text-zinc-500">{v.title.split("—")[1]}</span>
                </span>
                {v.isCurrent ? (
                  <span className="rounded bg-emerald-100 px-1 py-px text-[10px] font-semibold text-emerald-700">
                    Current
                  </span>
                ) : (
                  <span className="text-[10px] font-medium text-zinc-400">
                    {VERSION_STATE_LABEL[v.state]}
                  </span>
                )}
              </span>
              <span className="text-xs text-zinc-500">{v.notes}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {isHistory && !compact && (
        <span className="hidden sm:inline-flex items-center text-[11px] text-amber-700 font-medium">
          (Bản lịch sử — chỉ xem)
        </span>
      )}
    </div>
  );
}
export function ViewportControl({
  viewportPreset,
  customWidth,
  desktopWidth,
  previewScale,
  onViewportChange,
}: {
  viewportPreset: ViewportPresetId;
  customWidth: number;
  desktopWidth: number;
  previewScale: number;
  onViewportChange: (preset: ViewportPresetId, customWidth?: number) => void;
}) {
  const viewportLabel =
    viewportPreset === "desktop"
      ? "Desktop"
      : viewportPreset === "tablet"
        ? "Tablet · 820px"
        : viewportPreset === "mobile"
          ? "Mobile · 390px"
          : `${customWidth}px`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs sm:text-sm font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 transition-colors cursor-pointer"
        aria-label="Đổi kích thước màn hình"
        title={`Trang ${viewportPreset === "desktop" ? desktopWidth : viewportPreset === "tablet" ? 820 : viewportPreset === "mobile" ? 390 : customWidth}px · Thu phóng ${Math.round(previewScale * 100)}%`}
      >
        <Monitor className="size-3.5 text-zinc-600 shrink-0" />
        <span className="whitespace-nowrap">{viewportLabel}</span>
        {previewScale < .995 && <span className="viewport-scale">{Math.round(previewScale * 100)}%</span>}
        <ChevronDown className="size-3 text-zinc-400" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Kích thước xem (Viewport)</DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={() => onViewportChange("desktop")}
          className={cn(viewportPreset === "desktop" && "bg-indigo-50 text-indigo-700 font-medium cursor-pointer")}
        >
          <Monitor className="size-4 text-zinc-400" />
          Desktop · {desktopWidth}px
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onViewportChange("tablet")}
          className={cn(viewportPreset === "tablet" && "bg-indigo-50 text-indigo-700 font-medium cursor-pointer")}
        >
          <Tablet className="size-4 text-zinc-400" />
          Tablet · 820px
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onViewportChange("mobile")}
          className={cn(viewportPreset === "mobile" && "bg-indigo-50 text-indigo-700 font-medium cursor-pointer")}
        >
          <Smartphone className="size-4 text-zinc-400" />
          Mobile · 390px
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => onViewportChange("custom", 1024)}
          className={cn(viewportPreset === "custom" && "bg-indigo-50 text-indigo-700 font-medium cursor-pointer")}
        >
          <Monitor className="size-4 text-zinc-400" />
          Tùy chỉnh · 1024px
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface ViewControlsProps {
  viewportPreset: ViewportPresetId;
  customWidth: number;
  onViewportChange: (preset: ViewportPresetId, customWidth?: number) => void;
  compareSelection: CompareSelection | null;
  onCompareSelect: (sel: CompareSelection) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export function ViewControls({
  viewportPreset,
  customWidth,
  onViewportChange,
  compareSelection,
  onCompareSelect,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: ViewControlsProps) {
const viewportLabel = viewportPreset === "desktop" ? "Desktop" : viewportPreset === "tablet" ? "Tablet · 820px" : viewportPreset === "mobile" ? "Mobile · 390px" : `${customWidth}px`;
return <div className="header-view-controls">        {/* Viewport Resolution Dropdown (e.g. 1440 × 900 v) */}
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 transition-colors"
            aria-label="Đổi kích thước màn hình"
          >
            <Monitor className="size-4 text-zinc-600 shrink-0" />
            <span className="whitespace-nowrap">{viewportLabel}</span>
            <ChevronDown className="size-3.5 text-zinc-400" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Kích thước xem (Viewport)</DropdownMenuLabel>
            <DropdownMenuItem
              onSelect={() => onViewportChange("desktop")}
              className={cn(viewportPreset === "desktop" && "bg-indigo-50 text-indigo-700 font-medium")}
            >
              <Monitor className="size-4 text-zinc-400" />
              Desktop · Tự khớp chiều rộng
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => onViewportChange("tablet")}
              className={cn(viewportPreset === "tablet" && "bg-indigo-50 text-indigo-700 font-medium")}
            >
              <Tablet className="size-4 text-zinc-400" />
              Tablet · 820px
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => onViewportChange("mobile")}
              className={cn(viewportPreset === "mobile" && "bg-indigo-50 text-indigo-700 font-medium")}
            >
              <Smartphone className="size-4 text-zinc-400" />
              Mobile · 390px
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => onViewportChange("custom", 1024)}
              className={cn(viewportPreset === "custom" && "bg-indigo-50 text-indigo-700 font-medium")}
            >
              <Monitor className="size-4 text-zinc-400" />
              Tùy chỉnh · 1024px
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Compare Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(
              "flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 transition-colors",
              compareSelection && "border-indigo-300 bg-indigo-50 text-indigo-700",
            )}
            aria-label="So sánh phiên bản"
          >
            <span>Compare</span>
            <ChevronDown className="size-3.5 text-zinc-400" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>Before / After (đề xuất)</DropdownMenuLabel>
            <DropdownMenuItem
              onSelect={() =>
                onCompareSelect({ kind: "proposal", left: "Trước", right: "Sau (V2)" })
              }
            >
              <GitCompareArrows className="size-4 text-zinc-400" />
              Đề xuất đổi màu nút mua
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>V1 / V2 (phiên bản)</DropdownMenuLabel>
            <DropdownMenuItem
              onSelect={() => onCompareSelect({ kind: "versions", left: "V1", right: "V2" })}
            >
              <GitCompareArrows className="size-4 text-zinc-400" />
              V1 — Bản giao đầu ↔ V2 — Sửa theo khách
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Undo & Redo buttons */}
        <div className="flex items-center gap-1.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="flex items-center justify-center rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                aria-label="Hoàn tác"
              >
                <Undo2 className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Hoàn tác</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                className="flex items-center justify-center rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                aria-label="Làm lại"
              >
                <Redo2 className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Làm lại</TooltipContent>
          </Tooltip>
        </div>

</div>;
}
export function PeopleControl({ participants }: Pick<ReviewHeaderProps, "participants">) {
const onlineCount = participants.filter(p => p.online).length;
return <>        {/* Avatars + "3 online" */}
        <Popover>
          <PopoverTrigger
            className="flex items-center gap-2 group cursor-pointer focus:outline-none rounded-lg p-1 hover:bg-zinc-50 transition-colors"
            aria-label="Danh sách người tham gia"
          >
            <span className="flex -space-x-2 items-center">
              {participants.slice(0, 3).map((p) => (
                <span
                  key={p.id}
                  className="relative size-7 rounded-full ring-2 ring-white overflow-hidden shadow-xs bg-zinc-200 shrink-0"
                  title={`${p.name} (${p.role})`}
                >
                  {p.avatar ? (
                    <img src={p.avatar} alt={p.name} className="size-full object-cover" />
                  ) : (
                    <span
                      className="grid size-full place-items-center text-[10px] font-semibold text-white"
                      style={{ backgroundColor: p.color }}
                    >
                      {p.name
                        .split(" ")
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                  )}
                  {p.online && (
                    <span className="absolute bottom-0 right-0 size-2 rounded-full bg-emerald-500 ring-1.5 ring-white" />
                  )}
                </span>
              ))}
            </span>
            <span className="text-xs text-zinc-600 font-normal select-none hidden sm:inline">
              {onlineCount} online
            </span>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-68 p-0 shadow-lg border-zinc-200">
            <div className="border-b border-zinc-100 px-3.5 py-2.5 bg-zinc-50/60">
              <p className="text-sm font-semibold text-zinc-900">Thành viên</p>
              <p className="text-xs text-zinc-500">{onlineCount} đang online</p>
            </div>
            <ul className="p-1.5 space-y-0.5">
              {participants.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-zinc-50 transition-colors"
                >
                  <div className="relative size-7 rounded-full overflow-hidden ring-1 ring-zinc-200 shrink-0">
                    {p.avatar ? (
                      <img src={p.avatar} alt={p.name} className="size-full object-cover" />
                    ) : (
                      <span
                        className="grid size-full place-items-center text-[10px] font-semibold text-white"
                        style={{ backgroundColor: p.color }}
                      >
                        {p.name
                          .split(" ")
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join("")}
                      </span>
                    )}
                    {p.online && (
                      <span className="absolute bottom-0 right-0 size-2 rounded-full bg-emerald-500 ring-1.5 ring-white" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-900">{p.name}</p>
                    <p className="text-xs text-zinc-500">
                      {p.role === "owner" ? "Chủ dự án" : p.role === "guest" ? "Khách" : "Người duyệt"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      p.online ? "bg-emerald-500" : "bg-zinc-300",
                    )}
                  />
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>

</>;
}
