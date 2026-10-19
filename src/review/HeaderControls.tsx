import { Monitor, Tablet, Smartphone, Undo2, Redo2, GitCompareArrows, ChevronDown, Eye, History, Plus } from "lucide-react";
import { useRef } from "react";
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

export function PeopleControl({ participants, collaborationStatus = "connecting", isSaving = false }: Pick<ReviewHeaderProps, "participants" | "collaborationStatus" | "isSaving">) {
  const onlineCount = participants.filter((p) => p.online).length;
  const visibleParticipants = participants.slice(0, 4);
  const extraCount = participants.length > 4 ? participants.length - 4 : 0;

  return (
    <>
      <Popover>
        <PopoverTrigger
          className="flex h-[34px] items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 transition-colors cursor-pointer outline-none"
          aria-label="Team and participants"
        >
          <span className="flex -space-x-1.5 items-center">
            {participants.length === 0 ? (
              <span className="grid size-6 rounded-full ring-2 ring-white bg-blue-50 text-[#087BFF] place-items-center text-[10px] font-bold shadow-xs">
                You
              </span>
            ) : (
              visibleParticipants.map((p) => (
                <span
                  key={p.id}
                  className="relative size-6 rounded-full ring-2 ring-white overflow-hidden shadow-xs bg-zinc-200 shrink-0"
                  title={`${p.name} (${p.role}) · ${p.online ? "Active now" : "Offline"}`}
                >
                  {p.avatar ? (
                    <img src={p.avatar} alt={p.name} className="size-full object-cover" />
                  ) : (
                    <span
                      className="grid size-full place-items-center text-[9px] font-bold text-white uppercase"
                      style={{ backgroundColor: p.color || "#087BFF" }}
                    >
                      {p.name
                        .split(" ")
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                  )}
                  {p.online && (
                    <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-1.5 ring-white" />
                  )}
                </span>
              ))
            )}
            {extraCount > 0 && (
              <span className="grid size-6 rounded-full ring-2 ring-white bg-zinc-100 text-zinc-600 place-items-center text-[10px] font-semibold shrink-0 shadow-xs">
                +{extraCount}
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-xs text-zinc-600 font-normal select-none hidden sm:inline-flex">
            {onlineCount > 0 ? (
              <>
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{onlineCount} online</span>
              </>
            ) : (
              <span>{collaborationStatus === "offline" ? "Offline" : collaborationStatus === "live" ? "Collaborators" : "Connecting…"}</span>
            )}
          </span>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 p-0 shadow-lg border-zinc-200 bg-white">
          <div className="border-b border-zinc-100 px-3.5 py-2.5 bg-zinc-50/70">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-zinc-900">Project Collaborators</p>
              {onlineCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {onlineCount} active
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5" role="status">{isSaving ? "Saving changes…" : collaborationStatus === "live" ? "Live updates connected" : collaborationStatus === "offline" ? "Offline · reconnect to save" : "Reconnecting · checking for updates"}</p>
          </div>
          <ul className="p-1.5 space-y-0.5 max-h-72 overflow-y-auto">
            {participants.length === 0 ? (
              <li className="px-3 py-4 text-xs text-zinc-400 text-center">
                Invite teammates or clients to review together in realtime.
              </li>
            ) : (
              participants.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-zinc-50 transition-colors"
                >
                  <div className="relative size-7 rounded-full overflow-hidden ring-1 ring-zinc-200 shrink-0">
                    {p.avatar ? (
                      <img src={p.avatar} alt={p.name} className="size-full object-cover" />
                    ) : (
                      <span
                        className="grid size-full place-items-center text-[10px] font-bold text-white uppercase"
                        style={{ backgroundColor: p.color || "#087BFF" }}
                      >
                        {p.name
                          .split(" ")
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join("")}
                      </span>
                    )}
                    {p.online && (
                      <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-1.5 ring-white" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-900">{p.name}</p>
                    <p className="text-xs text-zinc-500 capitalize">
                      {p.role === "owner" ? "Project Owner" : p.role === "guest" ? "Guest Reviewer" : p.role}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "text-[11px] px-1.5 py-0.5 rounded font-medium",
                      p.online ? "bg-emerald-50 text-emerald-700 font-semibold" : "text-zinc-400"
                    )}
                  >
                    {p.online ? "Active" : "Offline"}
                  </span>
                </li>
              ))
            )}
          </ul>
        </PopoverContent>
      </Popover>
    </>
  );
}
