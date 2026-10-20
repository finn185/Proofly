import { memo, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ProoflyLogo from "@/components/ProoflyLogo";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Globe,
  Link2,
  X,
  Compass,
  MousePointer2,
  Undo2,
  Redo2,
  HelpCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import type { AppMode, DemoRoute, Participant, ViewportPresetId } from "@/review/types";
import { PeopleControl, ProjectControls, ViewportControl } from "./HeaderControls";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/menu";
import type { CollaborationStatus } from "./useReviewCollaboration";

export interface ReviewHeaderProps {
  clientReview?: boolean;
  isDemo?: boolean;
  projectName: string;
  websiteUrl: string;
  onOpenNewProject: () => void;
  onUrlChange: (newUrl: string) => void;
  onResetToDemo?: () => void;
  isCustomProject?: boolean;
  route: DemoRoute;
  mode: AppMode;
  onModeChange: (m: AppMode) => void;
  viewportPreset: ViewportPresetId;
  customWidth: number;
  desktopWidth: number;
  previewScale: number;
  onViewportChange: (preset: ViewportPresetId, customWidth?: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  participants: Participant[];
  collaborationStatus?: CollaborationStatus;
  isSaving?: boolean;
  onOpenShortcuts?: () => void;
}

const MODES = [
  { id: "browse", label: "Browse", shortcut: "H or 1", hint: "Interact with live links", icon: Compass },
  { id: "inspect", label: "Inspect", shortcut: "V or 2", hint: "Drop pins & visual feedback", icon: MousePointer2 },
] as const;

export function ModeSwitch({
  mode,
  onModeChange,
}: {
  mode: AppMode;
  onModeChange: (m: AppMode) => void;
}) {
  return (
    <div className="header-modes shrink-0" role="group" aria-label="Review mode">
      {MODES.map(({ id, label, shortcut, icon: Icon }) => (
        <Tooltip key={id}>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-pressed={mode === id}
              onClick={() => onModeChange(id)}
              className={cn("header-mode cursor-pointer", mode === id && "is-active")}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {label} mode ({shortcut})
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

function WebsiteAddress({
  websiteUrl,
  route,
  isCustomProject,
  onUrlChange,
}: Pick<ReviewHeaderProps, "websiteUrl" | "route" | "isCustomProject" | "onUrlChange">) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(websiteUrl);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setValue(websiteUrl);
  }, [websiteUrl]);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  function cancel() {
    setValue(websiteUrl);
    setEditing(false);
  }
  useEscapeDismiss(editing, cancel, ESCAPE_PRIORITY.editor);

  return editing ? (
    <form
      className="header-address is-editing"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) {
          onUrlChange(value.trim());
          setEditing(false);
        }
      }}
    >
      <Globe size={14} />
      <input
        ref={input}
        aria-label="Website URL"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.nativeEvent.isComposing && !e.repeat) {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
        placeholder="https://example.com"
      />
      <button type="button" onClick={cancel} aria-label="Cancel URL edit">
        <X size={14} />
      </button>
      <button type="submit" disabled={!value.trim()} aria-label="Open URL">
        <ArrowRight size={14} />
      </button>
    </form>
  ) : (
    <button
      type="button"
      className="header-address cursor-pointer"
      onClick={() => setEditing(true)}
      aria-label="Enter or change website URL"
      title={websiteUrl}
    >
      <Globe size={14} />
      <span>
        {websiteUrl}
        {!isCustomProject && route !== "/" ? route : ""}
      </span>
      <ChevronRight size={13} />
    </button>
  );
}

function ShareButton() {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setState("copied");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="header-share-wrap">
      <button
        type="button"
        onClick={share}
        className="header-share cursor-pointer"
        aria-label="Share review link"
      >
        {state === "copied" ? <Check size={15} /> : <Link2 size={15} />}
        <span>{state === "copied" ? "Copied" : "Share"}</span>
      </button>
      <span
        role="status"
        className={state === "error" ? "header-share-error" : "sr-only"}
      >
        {state === "error"
          ? "Could not copy link. Please copy directly from your browser."
          : state === "copied"
            ? "Review link copied"
            : ""}
      </span>
    </div>
  );
}

const ReviewHeader = memo(function ReviewHeader(props: ReviewHeaderProps) {
  return (
    <header className="review-header">
      <div className="header-top-row">
        <div className="header-context">
        {props.clientReview ? <div className="header-project flex items-center gap-2 min-w-0">
          <Link to="/" aria-label="Proofly home"><ProoflyLogo size="sm" /></Link>
          <span className="text-zinc-300" aria-hidden="true">/</span>
          <span className="max-w-[16rem] sm:max-w-[22rem] md:max-w-[28rem] truncate text-sm font-semibold" title={props.projectName}>{props.projectName}</span>
          {props.isDemo && (
            <span className="hidden lg:inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live Sandbox
            </span>
          )}
        </div> : <ProjectControls
          projectName={props.projectName}
          onResetToDemo={props.onResetToDemo}
          isCustomProject={props.isCustomProject}
          onOpenNewProject={props.onOpenNewProject}
        />}
        </div>

        {/* Center: Mode Switch + Viewport Resolution + URL Address */}
        <div className="header-navigation flex items-center gap-2.5 min-w-0">
          <ModeSwitch mode={props.mode} onModeChange={props.onModeChange} />
          <ViewportControl
            viewportPreset={props.viewportPreset}
            customWidth={props.customWidth}
            desktopWidth={props.desktopWidth}
            previewScale={props.previewScale}
            onViewportChange={props.onViewportChange}
          />
          <div className="header-address-slot hidden md:block">
            {props.clientReview ? <div className="header-address" title={props.websiteUrl}>
              <Globe size={14} aria-hidden="true" /><span>{props.websiteUrl}</span>
            </div> : <WebsiteAddress
              websiteUrl={props.websiteUrl}
              route={props.route}
              isCustomProject={props.isCustomProject}
              onUrlChange={props.onUrlChange}
            />}
          </div>
        </div>

        {/* Right: Undo/Redo + People + Share */}
        <div className="header-team">
          <div className="flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={props.onUndo}
                  disabled={!props.canUndo}
                  className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  aria-label="Undo"
                >
                  <Undo2 className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Undo (Ctrl+Z)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={props.onRedo}
                  disabled={!props.canRedo}
                  className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  aria-label="Redo"
                >
                  <Redo2 className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Redo (Ctrl+Shift+Z / Ctrl+Y)</TooltipContent>
            </Tooltip>

            {props.onOpenShortcuts && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={props.onOpenShortcuts}
                    className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 transition-colors cursor-pointer"
                    aria-label="Keyboard Shortcuts (?)"
                  >
                    <HelpCircle className="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Keyboard Shortcuts (?)</TooltipContent>
              </Tooltip>
            )}
          </div>

          <PeopleControl participants={props.participants} collaborationStatus={props.collaborationStatus} isSaving={props.isSaving} />
          <ShareButton />
          {props.isDemo && (
            <Link
              to="/register"
              className="header-cta-special hidden sm:inline-flex"
            >
              <span>Review your own site</span>
              <ArrowRight className="header-cta-special-arrow size-3.5" />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
});

export default ReviewHeader;
