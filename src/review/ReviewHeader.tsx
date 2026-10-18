import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Globe,
  Link2,
  X,
  Compass,
  MousePointer2,
  MessageSquare,
  Undo2,
  Redo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import type { AppMode, DemoRoute, Participant, ViewportPresetId } from "@/review/types";
import { PeopleControl, ProjectControls, ViewportControl } from "./HeaderControls";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/menu";

export interface ReviewHeaderProps {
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
}

const MODES = [
  { id: "browse", label: "Duyệt web", icon: Compass },
  { id: "inspect", label: "Kiểm tra", icon: MousePointer2 },
  { id: "comment", label: "Góp ý", icon: MessageSquare },
] as const;

export function ModeSwitch({
  mode,
  onModeChange,
}: {
  mode: AppMode;
  onModeChange: (m: AppMode) => void;
}) {
  return (
    <div className="header-modes shrink-0" role="group" aria-label="Chế độ review">
      {MODES.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={mode === id}
          onClick={() => onModeChange(id)}
          className={cn("header-mode cursor-pointer", mode === id && "is-active")}
        >
          <Icon size={14} />
          <span>{label}</span>
        </button>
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
      <button type="button" onClick={cancel} aria-label="Hủy chỉnh URL">
        <X size={14} />
      </button>
      <button type="submit" disabled={!value.trim()} aria-label="Mở URL">
        <ArrowRight size={14} />
      </button>
    </form>
  ) : (
    <button
      type="button"
      className="header-address cursor-pointer"
      onClick={() => setEditing(true)}
      aria-label="Nhập hoặc đổi Website URL"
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
        aria-label="Chia sẻ link review"
      >
        {state === "copied" ? <Check size={15} /> : <Link2 size={15} />}
        <span>{state === "copied" ? "Đã sao chép" : "Chia sẻ"}</span>
      </button>
      <span
        role="status"
        className={state === "error" ? "header-share-error" : "sr-only"}
      >
        {state === "error"
          ? "Không thể sao chép. Hãy sao chép URL trên trình duyệt."
          : state === "copied"
            ? "Đã sao chép link review"
            : ""}
      </span>
    </div>
  );
}

export default function ReviewHeader(props: ReviewHeaderProps) {
  return (
    <header className="review-header">
      <div className="header-top-row">
        <div className="header-context">
        <ProjectControls
          projectName={props.projectName}
          onResetToDemo={props.onResetToDemo}
          isCustomProject={props.isCustomProject}
          onOpenNewProject={props.onOpenNewProject}
        />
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
            <WebsiteAddress
              websiteUrl={props.websiteUrl}
              route={props.route}
              isCustomProject={props.isCustomProject}
              onUrlChange={props.onUrlChange}
            />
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
                  className="flex items-center justify-center rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  aria-label="Hoàn tác"
                >
                  <Undo2 className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Hoàn tác</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={props.onRedo}
                  disabled={!props.canRedo}
                  className="flex items-center justify-center rounded-lg border border-zinc-200 bg-white p-2 text-zinc-600 shadow-2xs hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  aria-label="Làm lại"
                >
                  <Redo2 className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Làm lại</TooltipContent>
            </Tooltip>
          </div>

          <PeopleControl participants={props.participants} />
          <ShareButton />
        </div>
      </div>
    </header>
  );
}
