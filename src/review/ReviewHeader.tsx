import {
  MousePointer2,
  Crosshair,
  MessageSquare,
  Monitor,
  Tablet,
  Smartphone,
  RotateCcw,
  RotateCw,
  GitCompareArrows,
  Share2,
  ChevronDown,
  Eye,
  History,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { VIEWPORT_PRESETS } from "@/review/types";
import type {
  AppMode,
  CompareSelection,
  DemoRoute,
  Participant,
  ReviewVersion,
  ViewportPresetId,
} from "@/review/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/menu";

interface ReviewHeaderProps {
  projectName: string;
  route: DemoRoute;
  mode: AppMode;
  onModeChange: (m: AppMode) => void;
  versions: ReviewVersion[];
  selectedVersionId: string;
  onSelectVersion: (id: string) => void;
  viewportPreset: ViewportPresetId;
  customWidth: number;
  onViewportChange: (preset: ViewportPresetId, customWidth?: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  participants: Participant[];
  onCompareSelect: (sel: CompareSelection) => void;
  compareSelection: CompareSelection | null;
  connectionStatus: "loading" | "live";
}

const MODES: { id: AppMode; label: string; icon: typeof MousePointer2 }[] = [
  { id: "browse", label: "Browse", icon: MousePointer2 },
  { id: "inspect", label: "Inspect", icon: Crosshair },
  { id: "comment", label: "Comment", icon: MessageSquare },
];

const VERSION_STATE_LABEL: Record<ReviewVersion["state"], string> = {
  draft: "Nháp",
  "in-review": "Đang review",
  closed: "Đã đóng",
  archived: "Lưu trữ",
};

export default function ReviewHeader(props: ReviewHeaderProps) {
  const {
    projectName,
    route,
    mode,
    onModeChange,
    versions,
    selectedVersionId,
    onSelectVersion,
    viewportPreset,
    customWidth,
    onViewportChange,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    participants,
    onCompareSelect,
    compareSelection,
    connectionStatus,
  } = props;

  const selectedVersion = versions.find((v) => v.id === selectedVersionId) ?? versions[0];
  const isHistory = !selectedVersion.isCurrent;
  const onlineCount = participants.filter((p) => p.online).length;

  return (
    <header className="z-30 flex h-12 shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-3">
      {/* Logo + project */}
      <div className="flex items-center gap-2">
        <span className="grid size-6 place-items-center rounded-md bg-indigo-600 text-[11px] font-bold text-white">
          P
        </span>
        <span className="hidden text-sm font-semibold text-zinc-900 sm:inline">Proofly</span>
        <span className="hidden text-zinc-300 sm:inline">/</span>
        <span className="max-w-[10rem] truncate text-sm font-medium text-zinc-700">
          {projectName}
        </span>
      </div>

      {/* Version dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "ml-1 flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors",
            isHistory
              ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              : "border-zinc-200 text-zinc-700 hover:bg-zinc-50",
          )}
        >
          {isHistory ? <History className="size-3.5" /> : <Eye className="size-3.5" />}
          <span className="max-w-[11rem] truncate">
            {selectedVersion.title.split("—")[0].trim()}
          </span>
          <span
            className={cn(
              "rounded px-1 py-px text-[10px] font-semibold",
              isHistory ? "bg-amber-200/70 text-amber-900" : "bg-emerald-100 text-emerald-700",
            )}
          >
            {isHistory ? "History" : "Current"}
          </span>
          <ChevronDown className="size-3 text-zinc-400" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuLabel>Phiên bản review</DropdownMenuLabel>
          {versions.map((v) => (
            <DropdownMenuItem
              key={v.id}
              onSelect={() => onSelectVersion(v.id)}
              className={cn("flex-col items-start gap-0.5", v.id === selectedVersionId && "bg-zinc-50")}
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

      {isHistory && (
        <span className="hidden items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 lg:flex">
          <History className="size-3" /> Bản lịch sử — chỉ xem
        </span>
      )}

      {/* Route */}
      <div className="ml-1 hidden min-w-0 items-center rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600 md:flex">
        <span className="truncate font-mono">{route === "/" ? "studio-shoes.com" : `studio-shoes.com${route}`}</span>
      </div>

      {/* Connection */}
      <span
        className={cn(
          "hidden items-center gap-1.5 text-xs font-medium lg:flex",
          connectionStatus === "live" ? "text-emerald-600" : "text-amber-600",
        )}
      >
        {connectionStatus === "live" ? (
          <>
            <span className="size-1.5 rounded-full bg-emerald-500" /> Live
          </>
        ) : (
          <>
            <Loader2 className="size-3 animate-spin" /> Đang kết nối…
          </>
        )}
      </span>

      <div className="ml-auto flex items-center gap-1">
        {/* Modes */}
        <div className="flex items-center rounded-lg bg-zinc-100 p-0.5" role="tablist" aria-label="Chế độ xem">
          {MODES.map(({ id, label, icon: Icon }) => (
            <Tooltip key={id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === id}
                  onClick={() => onModeChange(id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                    mode === id
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-zinc-500 hover:text-zinc-800",
                  )}
                >
                  <Icon className="size-3.5" />
                  <span className="hidden xl:inline">{label}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          ))}
        </div>

        {/* Viewport */}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100">
            {viewportPreset === "desktop" ? (
              <Monitor className="size-4" />
            ) : viewportPreset === "tablet" ? (
              <Tablet className="size-4" />
            ) : viewportPreset === "mobile" ? (
              <Smartphone className="size-4" />
            ) : (
              <Monitor className="size-4" />
            )}
            <span className="hidden lg:inline">
              {viewportPreset === "custom" ? `${customWidth}px` : VIEWPORT_PRESETS.find((v) => v.id === viewportPreset)?.width + "px"}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Kích thước xem</DropdownMenuLabel>
            {VIEWPORT_PRESETS.map((p) => (
              <DropdownMenuItem
                key={p.id}
                onSelect={() => onViewportChange(p.id)}
                className={cn(viewportPreset === p.id && "bg-indigo-50 text-indigo-700")}
              >
                {p.id === "desktop" ? (
                  <Monitor className="size-4 text-zinc-400" />
                ) : p.id === "tablet" ? (
                  <Tablet className="size-4 text-zinc-400" />
                ) : (
                  <Smartphone className="size-4 text-zinc-400" />
                )}
                {p.label} · {p.width}px
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => onViewportChange("custom", 1024)}
              className={cn(viewportPreset === "custom" && "bg-indigo-50 text-indigo-700")}
            >
              <Monitor className="size-4 text-zinc-400" /> Tùy chỉnh · 1024px
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Undo/Redo */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-30 disabled:hover:bg-transparent"
              aria-label="Hoàn tác"
            >
              <RotateCcw className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Hoàn tác (Ctrl+Z)</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-30 disabled:hover:bg-transparent"
              aria-label="Làm lại"
            >
              <RotateCw className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Làm lại (Ctrl+Y)</TooltipContent>
        </Tooltip>

        {/* Compare */}
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
              compareSelection
                ? "bg-indigo-50 text-indigo-700"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-800",
            )}
          >
            <GitCompareArrows className="size-4" />
            <span className="hidden lg:inline">Compare</span>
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

        {/* Avatars + People */}
        <Popover>
          <PopoverTrigger className="ml-1 flex items-center rounded-full border border-zinc-200 bg-white p-0.5 transition-colors hover:border-indigo-300">
            <span className="flex -space-x-1.5">
              {participants.slice(0, 4).map((p) => (
                <span
                  key={p.id}
                  className="relative grid size-6 place-items-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white"
                  style={{ backgroundColor: p.color }}
                  title={p.name}
                >
                  {p.name
                    .split(" ")
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join("")}
                  {p.online && (
                    <span className="absolute -bottom-px -right-px size-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                  )}
                </span>
              ))}
            </span>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-0">
            <div className="border-b border-zinc-100 px-3 py-2.5">
              <p className="text-sm font-semibold text-zinc-900">People</p>
              <p className="text-xs text-zinc-500">{onlineCount} đang online (mô phỏng)</p>
            </div>
            <ul className="p-1">
              {participants.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
                  <span
                    className="grid size-7 place-items-center rounded-full text-[11px] font-semibold text-white"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.name
                      .split(" ")
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join("")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-900">{p.name}</p>
                    <p className="text-xs text-zinc-500">
                      {p.role === "owner" ? "Owner" : p.role === "guest" ? "Khách" : "Người duyệt"}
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

        {/* Share (chưa hỗ trợ) */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              disabled
              className="ml-1 flex items-center gap-1.5 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-400"
              aria-label="Share (chưa khả dụng ở bản demo)"
            >
              <Share2 className="size-3.5" />
              <span className="hidden lg:inline">Share</span>
            </button>
          </TooltipTrigger>
          <TooltipContent>Chưa khả dụng ở bản demo</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
