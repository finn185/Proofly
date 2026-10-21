import { useState, useEffect, useRef } from "react";
import { MousePointer2, Crosshair, Pencil, Square, Circle, Pen, Highlighter, Type, MessageSquare, Check, HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverAnchor, PopoverContent, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/menu";
import { MARKUP_COLORS, type MarkupToolId, type ToolId } from "@/review/types";
import FigmaArrowIcon from "./FigmaArrowIcon";

interface ToolPaletteProps {
  activeTool: ToolId | null;
  activeMarkup: MarkupToolId;
  activeColor?: string;
  onSelectTool: (tool: ToolId) => void;
  onSelectMarkup: (tool: MarkupToolId) => void;
  onSelectColor?: (color: string) => void;
  onOpenShortcuts?: () => void;
  disabled?: boolean;
}

const TOOLS = [
  { id: "select", label: "Select & Move", shortcut: "V", icon: MousePointer2 },
  { id: "select-element", label: "Select Element", shortcut: "E", icon: Crosshair },
  { id: "comment", label: "Comment Pin", shortcut: "C", icon: MessageSquare },
  { id: "markup", label: "Draw Markup", shortcut: "M", icon: Pencil },
  { id: "edit-text", label: "Edit Copy", shortcut: "T", icon: Type },
] as const;

const MARKUP_SHAPES = [
  { id: "arrow", label: "Arrow", shortcut: "A / L", icon: FigmaArrowIcon, hint: "Hold Shift to lock 45°/90°" },
  { id: "rectangle", label: "Rectangle", shortcut: "R", icon: Square, hint: "Hold Shift for square" },
  { id: "circle", label: "Circle", shortcut: "O", icon: Circle, hint: "Hold Shift for circle" },
  { id: "pen", label: "Pen", shortcut: "P", icon: Pen, hint: "Hold Shift for straight line" },
  { id: "highlight", label: "Highlight", shortcut: "U", icon: Highlighter, hint: "Highlight area (U or ⇧H)" },
] as const;

export default function ToolPalette({
  activeTool,
  activeMarkup,
  activeColor = "#087BFF",
  onSelectTool,
  onSelectMarkup,
  onSelectColor,
  onOpenShortcuts,
  disabled,
}: ToolPaletteProps) {
  const [markupOpen, setMarkupOpen] = useState(false);
  const markupButton = useRef<HTMLButtonElement>(null);
  const isMarkupOpen = markupOpen && activeTool === "markup" && !disabled;

  // Auto-close popover if active tool is switched to another tool, and clear stale toolbar focus
  useEffect(() => {
    if (activeTool !== "markup") {
      setMarkupOpen(false);
    }
    const clearFocus = () => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl?.closest(".editing-tools, .markup-popover")) {
        activeEl.blur();
      }
      if (activeTool !== "markup") {
        markupButton.current?.blur();
      }
    };
    clearFocus();
    const raf = requestAnimationFrame(clearFocus);
    const timer = window.setTimeout(clearFocus, 180);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [activeTool, activeMarkup, isMarkupOpen]);

  // Auto-close popover when markup shape is changed (e.g. via keyboard shortcut R, A, O, P, U)
  useEffect(() => {
    setMarkupOpen(false);
  }, [activeMarkup]);

  const activeShape = MARKUP_SHAPES.find((s) => s.id === activeMarkup);
  const CurrentMarkupIcon = activeShape ? activeShape.icon : Pencil;

  return (
    <div className="editing-tools" role="group" aria-label="Review tools">
      {TOOLS.map(({ id, label, icon: Icon }) => {
        // Always display the currently selected markup shape icon on the markup tool button
        const ToolIcon = id === "markup" ? CurrentMarkupIcon : Icon;

        const button = (
          <button
            ref={id === "markup" ? markupButton : undefined}
            data-review-tool={id}
            type="button"
            className={cn("editing-tool", activeTool === id && "is-active", id === "markup" && "editing-tool-markup")}
            aria-label={id === "markup" ? `Draw (${activeShape?.label || "Markup"})` : label}
            aria-pressed={activeTool === id}
            aria-expanded={id === "markup" ? isMarkupOpen : undefined}
            aria-haspopup={id === "markup" ? "dialog" : undefined}
            disabled={disabled}
            onClick={(e) => {
              if (id === "markup") {
                if (activeTool === "markup") {
                  setMarkupOpen((o) => !o);
                } else {
                  onSelectTool("markup");
                  setMarkupOpen(true);
                }
              } else {
                onSelectTool(id);
                setMarkupOpen(false);
              }
              e.currentTarget.blur();
            }}
          >
            <ToolIcon
              size={17}
              strokeWidth={1.7}
              style={id === "markup" && activeTool === "markup" ? { color: activeColor } : undefined}
            />
            {id === "markup" && (
              <span
                className="tool-submenu-dot"
                style={{
                  backgroundColor: activeColor,
                  opacity: activeTool === "markup" ? 1 : 0.4,
                }}
              />
            )}
          </button>
        );

        if (id === "markup") {
          return (
            <Popover key={id} open={isMarkupOpen} onOpenChange={setMarkupOpen}>
              <PopoverAnchor asChild>
                <div className="inline-flex">
                  <Tooltip>
                    <TooltipTrigger asChild>{button}</TooltipTrigger>
                    <TooltipContent side="top">
                      Draw: {activeShape?.label || "Markup"} (M)
                    </TooltipContent>
                  </Tooltip>
                </div>
              </PopoverAnchor>
              <PopoverContent
                side="top"
                align="center"
                sideOffset={12}
                collisionPadding={12}
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={(e) => {
                  e.preventDefault();
                  markupButton.current?.blur();
                }}
                onEscapeKeyDown={() => {
                  setMarkupOpen(false);
                  requestAnimationFrame(() => markupButton.current?.blur());
                }}
                onInteractOutside={(event) => {
                  if ((event.target as Element | null)?.closest(".editing-tool-markup")) event.preventDefault();
                }}
                className="markup-popover"
                data-markup-popover="true"
                aria-label="Markup tools"
              >
                <div className="markup-popover-title">
                  <span>MARKUP</span>
                  <span className="markup-popover-hint">
                    <kbd>Shift</kbd> lock angle &amp; ratio
                  </span>
                </div>
                <div className="markup-options">
                  {MARKUP_SHAPES.map(({ id: shape, label: name, shortcut, icon: Shape }) => (
                    <Tooltip key={shape}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`${name} (${shortcut})`}
                          aria-pressed={shape === activeMarkup}
                          className={cn("markup-option", shape === activeMarkup && "is-active")}
                          onClick={(e) => {
                            onSelectMarkup(shape);
                            setMarkupOpen(false);
                            e.currentTarget.blur();
                            markupButton.current?.blur();
                          }}
                        >
                          <Shape size={18} />
                          <span>{name}</span>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        {name} ({shortcut})
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </div>

                {/* Color Palette Bar */}
                <div className="markup-color-section">
                  <div className="markup-color-header">
                    <span className="markup-color-label">STROKE COLOR</span>
                    <span className="markup-color-preview-tag" style={{ color: activeColor }}>
                      <span className="markup-color-preview-dot" style={{ backgroundColor: activeColor }} />
                      {MARKUP_COLORS.find((c) => c.value === activeColor)?.label || "Custom"}
                    </span>
                  </div>
                  <div className="markup-color-palette" role="radiogroup" aria-label="Choose stroke color">
                    {MARKUP_COLORS.map((c) => {
                      const isSelected = activeColor === c.value;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          aria-label={c.label}
                          title={c.label}
                          className={cn("markup-color-swatch", isSelected && "is-selected")}
                          onClick={(e) => {
                            onSelectColor?.(c.value);
                            e.currentTarget.blur();
                          }}
                        >
                          <span
                            className="markup-color-dot"
                            style={{ backgroundColor: c.value }}
                          />
                          {isSelected && <Check size={11} className="markup-color-check" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          );
        }

        const toolDef = TOOLS.find((t) => t.id === id);
        return (
          <Tooltip key={id}>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent side="top">
              {toolDef?.label || label} ({toolDef?.shortcut || ""})
              {id === "edit-text" ? " · Click on any headline" : id === "select-element" ? " · Inspect & attach DOM element" : ""}
            </TooltipContent>
          </Tooltip>
        );
      })}

      {onOpenShortcuts && (
        <>
          <span className="w-px h-4 bg-zinc-200/80 mx-0.5" aria-hidden="true" />
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={(e) => {
                  onOpenShortcuts();
                  e.currentTarget.blur();
                }}
                className="editing-tool text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                aria-label="Keyboard Shortcuts (?)"
              >
                <HelpCircle size={16} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">
              Keyboard Shortcuts (?)
            </TooltipContent>
          </Tooltip>
        </>
      )}
    </div>
  );
}
