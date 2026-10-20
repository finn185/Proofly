import { Monitor, Tablet, Smartphone, Undo2, Redo2, GitCompareArrows, ChevronDown, Eye, History, Plus, UserRound } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { CompareSelection, ReviewVersion, ViewportPresetId } from "@/review/types";
import type { ReviewHeaderProps } from "./ReviewHeader";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/menu";
import ProoflyLogo from "@/components/ProoflyLogo";

const VERSION_STATE_LABEL: Record<ReviewVersion["state"], string> = {
  draft: "Draft",
  "in-review": "In Review",
  closed: "Closed",
  archived: "Archived",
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
          aria-label="Go to demo project"
          className="header-brand cursor-pointer flex items-center"
        >
          <ProoflyLogo size="sm" variant="full" className="transition-opacity hover:opacity-90" />
        </button>
        <span className="hidden text-zinc-300 sm:inline">/</span>

        {/* Project Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1 rounded-md px-1.5 py-1 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 transition-colors cursor-pointer">
            <span className="max-w-[16rem] sm:max-w-[22rem] md:max-w-[28rem] truncate font-semibold">{projectName}</span>
            <ChevronDown className="size-3 text-zinc-400" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-64"
            onCloseAutoFocus={(event) => {
              if (openingProject.current) {
                event.preventDefault();
                openingProject.current = false;
              }
            }}
          >
            <DropdownMenuLabel>Current Project</DropdownMenuLabel>
            <DropdownMenuItem
              onSelect={onResetToDemo}
              className={cn(!isCustomProject && "bg-[#EAF4FF] text-[#0055F4] font-semibold cursor-pointer")}
            >
              👠 Studio Shoes (Default Demo)
            </DropdownMenuItem>
            {isCustomProject && (
              <DropdownMenuItem className="bg-[#EAF4FF] text-[#0055F4] font-semibold cursor-pointer">
                🌐 {projectName} (Custom)
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                openingProject.current = true;
                onOpenNewProject();
              }}
              className="text-[#087BFF] font-semibold hover:bg-[#EAF4FF] cursor-pointer"
            >
              <Plus className="size-4" />
              Create new project (Enter URL)...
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
  const selectedVersion = versions.find((v) => v.id === selectedVersionId) ?? (!selectedVersionId ? versions[0] : undefined);
  if (!selectedVersion) return <span className="px-3 text-xs text-zinc-500">No accessible version</span>;
  const isHistory = !selectedVersion.isCurrent || selectedVersion.state !== "in-review";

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
            V{selectedVersion.ordinal} — {selectedVersion.title.split("—")[0].trim()}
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
          <DropdownMenuLabel>Review Versions</DropdownMenuLabel>
          {versions.map((v) => (
            <DropdownMenuItem
              key={v.id}
              onSelect={() => onSelectVersion(v.id)}
              className={cn("flex-col items-start gap-0.5 cursor-pointer", v.id === selectedVersionId && "bg-zinc-50")}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-medium text-zinc-900">
                  V{v.ordinal} — {v.title.split("—")[0].trim()}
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
          (Historical — read-only)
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
        className="flex h-[34px] items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs sm:text-sm font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 transition-colors cursor-pointer"
        aria-label="Change screen size"
        title={`Screen ${viewportPreset === "desktop" ? desktopWidth : viewportPreset === "tablet" ? 820 : viewportPreset === "mobile" ? 390 : customWidth}px · Zoom ${Math.round(previewScale * 100)}%`}
      >
        <Monitor className="size-3.5 text-zinc-600 shrink-0" />
        <span className="whitespace-nowrap">{viewportLabel}</span>
        {previewScale < 0.995 && <span className="viewport-scale">{Math.round(previewScale * 100)}%</span>}
        <ChevronDown className="size-3 text-zinc-400" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Screen Size (Viewport)</DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={() => onViewportChange("desktop")}
          className={cn(viewportPreset === "desktop" && "bg-[#EAF4FF] text-[#0055F4] font-semibold cursor-pointer")}
        >
          <Monitor className="size-4 text-zinc-400" />
          Desktop · {desktopWidth}px
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onViewportChange("tablet")}
          className={cn(viewportPreset === "tablet" && "bg-[#EAF4FF] text-[#0055F4] font-semibold cursor-pointer")}
        >
          <Tablet className="size-4 text-zinc-400" />
          Tablet · 820px
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onViewportChange("mobile")}
          className={cn(viewportPreset === "mobile" && "bg-[#EAF4FF] text-[#0055F4] font-semibold cursor-pointer")}
        >
          <Smartphone className="size-4 text-zinc-400" />
          Mobile · 390px
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => onViewportChange("custom", 1024)}
          className={cn(viewportPreset === "custom" && "bg-[#EAF4FF] text-[#0055F4] font-semibold cursor-pointer")}
        >
          <Monitor className="size-4 text-zinc-400" />
          Custom · 1024px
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
  const viewportLabel =
    viewportPreset === "desktop"
      ? "Desktop"
      : viewportPreset === "tablet"
        ? "Tablet · 820px"
        : viewportPreset === "mobile"
          ? "Mobile · 390px"
          : `${customWidth}px`;

  return (
    <div className="header-view-controls">
      {/* Viewport Resolution Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 transition-colors"
          aria-label="Change screen size"
        >
          <Monitor className="size-4 text-zinc-600 shrink-0" />
          <span className="whitespace-nowrap">{viewportLabel}</span>
          <ChevronDown className="size-3.5 text-zinc-400" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Screen Size (Viewport)</DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => onViewportChange("desktop")}
            className={cn(viewportPreset === "desktop" && "bg-[#EAF4FF] text-[#0055F4] font-semibold")}
          >
            <Monitor className="size-4 text-zinc-400" />
            Desktop · Fit width
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => onViewportChange("tablet")}
            className={cn(viewportPreset === "tablet" && "bg-[#EAF4FF] text-[#0055F4] font-semibold")}
          >
            <Tablet className="size-4 text-zinc-400" />
            Tablet · 820px
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => onViewportChange("mobile")}
            className={cn(viewportPreset === "mobile" && "bg-[#EAF4FF] text-[#0055F4] font-semibold")}
          >
            <Smartphone className="size-4 text-zinc-400" />
            Mobile · 390px
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => onViewportChange("custom", 1024)}
            className={cn(viewportPreset === "custom" && "bg-[#EAF4FF] text-[#0055F4] font-semibold")}
          >
            <Monitor className="size-4 text-zinc-400" />
            Custom · 1024px
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Compare Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 transition-colors",
            compareSelection && "border-[#087BFF]/40 bg-[#EAF4FF] text-[#0055F4]",
          )}
          aria-label="Compare versions"
        >
          <span>Compare</span>
          <ChevronDown className="size-3.5 text-zinc-400" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Before / After (Proposals)</DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() =>
              onCompareSelect({ kind: "proposal", left: "Before", right: "After (V2)" })
            }
          >
            <GitCompareArrows className="size-4 text-zinc-400" />
            Proposal: Change CTA button color
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>V1 / V2 (Versions)</DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => onCompareSelect({ kind: "versions", left: "V1", right: "V2" })}
          >
            <GitCompareArrows className="size-4 text-zinc-400" />
            V1 — Initial Delivery ↔ V2 — Client Revisions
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
              aria-label="Undo"
            >
              <Undo2 className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Undo</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="flex items-center justify-center rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-35 disabled:pointer-events-none transition-colors"
              aria-label="Redo"
            >
              <Redo2 className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Redo</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

const ROLE_LABEL: Record<string, string> = {
  owner: "Chủ dự án",
  admin: "Quản trị",
  approver: "Khách duyệt",
  client: "Khách hàng",
  reviewer: "Thành viên",
  guest: "Khách",
};

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "U"
  );
}

export function PeopleControl({ participants, collaborationStatus = "connecting", isSaving = false }: Pick<ReviewHeaderProps, "participants" | "collaborationStatus" | "isSaving">) {
  const onlineList = participants.filter((p) => p.online);
  const offlineList = participants.filter((p) => !p.online && !p.isGuest);
  const onlineCount = onlineList.length;
  const visibleAvatars = (onlineList.length > 0 ? onlineList : participants).slice(0, 3);
  const extraCount = Math.max(0, (onlineList.length > 0 ? onlineList.length : participants.length) - 3);
  const currentUser = participants.find((p) => p.isCurrentUser);
  const loginHref = `/login?redirectTo=${encodeURIComponent(window.location.pathname + window.location.search)}`;

  return (
    <Popover>
      <PopoverTrigger
        className="flex h-[34px] items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 transition-colors cursor-pointer outline-none"
        aria-label="Người tham gia"
      >
        <span className="flex -space-x-1.5 items-center">
          {visibleAvatars.map((p) => {
            const isGuest = Boolean(p.isGuest || p.role === "guest");
            return (
              <span
                key={p.id}
                className="relative inline-flex size-6 shrink-0 rounded-full ring-2 ring-white"
                title={`${p.name}${p.isCurrentUser ? " (Bạn)" : ""} · ${ROLE_LABEL[p.role] || "Thành viên"}`}
              >
                <span
                  className={cn(
                    "grid size-full rounded-full overflow-hidden place-items-center text-[9.5px] font-semibold",
                    isGuest ? "bg-zinc-100 text-zinc-600 border border-zinc-200" : "text-white"
                  )}
                  style={!isGuest && !p.avatar ? { backgroundColor: p.color || "#18181b" } : undefined}
                >
                  {p.avatar ? (
                    <img src={p.avatar} alt={p.name} className="size-full object-cover" />
                  ) : isGuest ? (
                    <UserRound className="size-3.5 text-zinc-500" />
                  ) : (
                    getInitials(p.name)
                  )}
                </span>
                {p.online && (
                  <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-1.5 ring-white" />
                )}
              </span>
            );
          })}
          {extraCount > 0 && (
            <span className="grid size-6 rounded-full ring-2 ring-white bg-zinc-100 text-zinc-700 place-items-center text-[10px] font-semibold shrink-0">
              +{extraCount}
            </span>
          )}
        </span>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-zinc-600 font-medium select-none">
          <span>{onlineCount || 1} đang xem</span>
        </span>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-0 shadow-xl border-zinc-200 bg-white rounded-xl overflow-hidden">
        {/* Header */}
        <div className="border-b border-zinc-100 px-4 py-3 bg-white">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold text-zinc-900">Người tham gia</p>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  collaborationStatus === "offline" ? "bg-zinc-400" : "bg-emerald-500"
                )}
              />
              {isSaving
                ? "Đang lưu…"
                : collaborationStatus === "offline"
                  ? "Ngoại tuyến"
                  : `${onlineCount || 1} đang xem`}
            </span>
          </div>
        </div>

        {/* Active Viewers List */}
        <div className="max-h-80 overflow-y-auto divide-y divide-zinc-100">
          <div className="p-2">
            <p className="px-2 py-1 text-[11px] font-medium text-zinc-400">
              Đang xem trang này
            </p>
            <ul className="space-y-0.5">
              {onlineList.map((p) => {
                const isGuest = Boolean(p.isGuest || p.role === "guest");
                return (
                  <li
                    key={p.id}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-zinc-50/80 transition-colors"
                  >
                    <div className="relative size-8 shrink-0">
                      <div
                        className={cn(
                          "grid size-full rounded-full overflow-hidden place-items-center text-[11px] font-semibold",
                          isGuest
                            ? "bg-zinc-100 text-zinc-600 border border-zinc-200"
                            : "text-white"
                        )}
                        style={!isGuest && !p.avatar ? { backgroundColor: p.color || "#18181b" } : undefined}
                      >
                        {p.avatar ? (
                          <img src={p.avatar} alt={p.name} className="size-full object-cover" />
                        ) : isGuest ? (
                          <UserRound className="size-4 text-zinc-500" />
                        ) : (
                          getInitials(p.name)
                        )}
                      </div>
                      <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[13px] font-medium text-zinc-900">
                          {isGuest ? "Khách xem qua link" : p.name}
                        </p>
                        {p.isCurrentUser && (
                          <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
                            Bạn
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11.5px] text-zinc-500">
                        {isGuest
                          ? "Truy cập không đăng nhập"
                          : p.email || "Tài khoản thành viên"}
                      </p>
                    </div>

                    <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                      {ROLE_LABEL[p.role] || "Thành viên"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Offline Project Members (if any) */}
          {offlineList.length > 0 && (
            <div className="p-2">
              <p className="px-2 py-1 text-[11px] font-medium text-zinc-400">
                Thành viên khác trong dự án ({offlineList.length})
              </p>
              <ul className="space-y-0.5">
                {offlineList.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 opacity-75 hover:opacity-100 hover:bg-zinc-50 transition-all"
                  >
                    <div className="relative size-7 shrink-0">
                      <div
                        className="grid size-full rounded-full overflow-hidden place-items-center text-[10px] font-semibold text-white"
                        style={{ backgroundColor: p.color || "#71717a" }}
                      >
                        {p.avatar ? (
                          <img src={p.avatar} alt={p.name} className="size-full object-cover" />
                        ) : (
                          getInitials(p.name)
                        )}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-zinc-800">{p.name}</p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {p.email || "Chưa trực tuyến"}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-zinc-400">
                      {ROLE_LABEL[p.role] || "Thành viên"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Context Footer for Guest vs Logged-in User */}
        {currentUser?.isGuest && (
          <div className="border-t border-zinc-100 bg-zinc-50 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[11.5px] text-zinc-600">Đang xem với tư cách Khách</span>
            <Link
              to={loginHref}
              className="text-[11.5px] font-semibold text-zinc-900 hover:underline whitespace-nowrap"
            >
              Đăng nhập →
            </Link>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
