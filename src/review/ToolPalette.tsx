import { useState, useEffect, useRef } from "react";
import { MousePointer2, Pencil, Square, Circle, Pen, Highlighter, Type, MessageSquare, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { focusAfterDismiss } from "@/lib/useEscapeDismiss";
import { Popover, PopoverAnchor, PopoverContent, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/menu";
import { MARKUP_COLORS, type MarkupToolId, type ToolId } from "@/review/types";

interface ToolPaletteProps {
  activeTool: ToolId | null;
  activeMarkup: MarkupToolId;
  activeColor?: string;
  onSelectTool: (tool: ToolId) => void;
  onSelectMarkup: (tool: MarkupToolId) => void;
  onSelectColor?: (color: string) => void;
  disabled?: boolean;
}

/**
 * Professional Figma-style Arrow Tool Icon:
 * Sharp 45° diagonal vector arrow with bold stem and proportional head wings.
 */
function FigmaArrowIcon({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <line x1="4.5" y1="15.5" x2="15.5" y2="4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <polyline points="8.5 4.5 15.5 4.5 15.5 11.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const TOOLS = [
  { id: "select", label: "Chọn và di chuyển (V)", icon: MousePointer2 },
  { id: "comment", label: "Góp ý (C)", icon: MessageSquare },
  { id: "markup", label: "Vẽ đánh dấu (M)", icon: Pencil },
  { id: "edit-text", label: "Sửa văn bản (T)", icon: Type },
] as const;

const MARKUP_SHAPES = [
  { id: "arrow", label: "Mũi tên", shortcut: "A", icon: FigmaArrowIcon, hint: "Giữ Shift để khóa góc 45°/90°" },
  { id: "rectangle", label: "Chữ nhật", shortcut: "R", icon: Square, hint: "Giữ Shift để vẽ hình vuông" },
  { id: "circle", label: "Hình tròn", shortcut: "O", icon: Circle, hint: "Giữ Shift để vẽ hình tròn đều" },
  { id: "pen", label: "Bút vẽ", shortcut: "P", icon: Pen, hint: "Giữ Shift để vẽ đường thẳng" },
  { id: "highlight", label: "Tô sáng", shortcut: "H", icon: Highlighter, hint: "Đánh dấu vùng sáng" },
] as const;

export default function ToolPalette({
  activeTool,
  activeMarkup,
  activeColor = "#8b5cf6",
  onSelectTool,
  onSelectMarkup,
  onSelectColor,
  disabled,
}: ToolPaletteProps) {
  const [markupOpen, setMarkupOpen] = useState(false);
  const markupButton = useRef<HTMLButtonElement>(null);

  // Auto-close popover if active tool is switched to another tool
  useEffect(() => {
    if (activeTool !== "markup") {
      setMarkupOpen(false);
    }
  }, [activeTool]);

  const activeShape = MARKUP_SHAPES.find((s) => s.id === activeMarkup);
  const CurrentMarkupIcon = activeShape ? activeShape.icon : Pencil;

  return (
    <div className="editing-tools" role="group" aria-label="Công cụ review">
      {TOOLS.map(({ id, label, icon: Icon }) => {
        // If markup is active, display the currently selected markup tool icon (like Figma)
        const ToolIcon = id === "markup" && activeTool === "markup" ? CurrentMarkupIcon : Icon;

        const button = (
          <button
            ref={id === "markup" ? markupButton : undefined}
            data-review-tool={id}
            type="button"
            className={cn("editing-tool", activeTool === id && "is-active", id === "markup" && "editing-tool-markup")}
            aria-label={id === "markup" ? `Vẽ đánh dấu (${activeShape?.label || "Bút vẽ"})` : label}
            aria-pressed={activeTool === id}
            aria-expanded={id === "markup" ? markupOpen : undefined}
            aria-haspopup={id === "markup" ? "dialog" : undefined}
            disabled={disabled}
            onClick={() => {
              if (id === "markup") {
                if (activeTool === "markup") {
                  // Toggle dropdown if already markup
                  setMarkupOpen((o) => !o);
                } else {
                  onSelectTool("markup");
                  setMarkupOpen(true);
                }
              } else {
                onSelectTool(id);
                setMarkupOpen(false);
              }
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
                style={{ backgroundColor: activeColor }}
              />
            )}
          </button>
        );

        if (id === "markup") {
          return (
            <Popover key={id} open={markupOpen && !disabled} onOpenChange={setMarkupOpen}>
              <PopoverAnchor asChild>
                <div className="inline-flex">
                  <Tooltip>
                    <TooltipTrigger asChild>{button}</TooltipTrigger>
                    <TooltipContent side="top">
                      Vẽ: {activeShape?.label || "Công cụ"} (M)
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
                onCloseAutoFocus={(e) => e.preventDefault()}
                onEscapeKeyDown={() => { requestAnimationFrame(() => focusAfterDismiss(markupButton.current)); }}
                onInteractOutside={(event) => {
                  if ((event.target as Element | null)?.closest(".editing-tool-markup")) event.preventDefault();
                }}
                className="markup-popover"
                data-markup-popover="true"
                aria-label="Markup tools"
              >
                <div className="markup-popover-title">
                  <span>ĐÁNH DẤU</span>
                  <span className="markup-popover-hint">
                    <kbd>Shift</kbd> khóa góc &amp; tỉ lệ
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
                          onClick={() => {
                            onSelectMarkup(shape);
                            setMarkupOpen(false);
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
                    <span className="markup-color-label">MÀU NÉT VẼ</span>
                    <span className="markup-color-preview-tag" style={{ color: activeColor }}>
                      <span className="markup-color-preview-dot" style={{ backgroundColor: activeColor }} />
                      {MARKUP_COLORS.find((c) => c.value === activeColor)?.label || "Tùy chọn"}
                    </span>
                  </div>
                  <div className="markup-color-palette" role="radiogroup" aria-label="Chọn màu vẽ">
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
                          onClick={() => onSelectColor?.(c.value)}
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

        return (
          <Tooltip key={id}>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent side="top">{label}{id === "edit-text" ? " · Bấm vào tiêu đề trang" : ""}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

