import { useState } from "react";
import {
  MousePointer2,
  PenTool,
  Type,
  Paintbrush,
  Ruler,
  ChevronRight,
  Circle,
  Square,
  ArrowUpRight,
  Highlighter,
  StickyNote,
  Minus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { MarkupToolId, ToolId } from "@/review/types";

interface ToolPaletteProps {
  activeTool: ToolId | null;
  onSelectTool: (tool: ToolId) => void;
}

const TOOLS: { id: ToolId; label: string; icon: typeof MousePointer2 }[] = [
  { id: "select", label: "Select", icon: MousePointer2 },
  { id: "markup", label: "Markup", icon: PenTool },
  { id: "edit-text", label: "Edit Text", icon: Type },
  { id: "style", label: "Style", icon: Paintbrush },
  { id: "measure", label: "Measure", icon: Ruler },
];

const MARKUP_TOOLS: { id: MarkupToolId; label: string; icon: typeof Minus }[] = [
  { id: "pin", label: "Pin", icon: Circle },
  { id: "rectangle", label: "Rectangle", icon: Square },
  { id: "circle", label: "Circle", icon: Circle },
  { id: "arrow", label: "Arrow", icon: ArrowUpRight },
  { id: "pen", label: "Pen", icon: PenTool },
  { id: "highlight", label: "Highlight", icon: Highlighter },
  { id: "text-note", label: "Text Note", icon: StickyNote },
];

export default function ToolPalette({ activeTool, onSelectTool }: ToolPaletteProps) {
  const [markupOpen, setMarkupOpen] = useState(false);
  const [activeMarkup, setActiveMarkup] = useState<MarkupToolId | null>(null);

  return (
    <div className="w-full p-2">
      <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
        Công cụ
      </p>
      <div className="flex flex-col gap-0.5">
        {TOOLS.map(({ id, label, icon: Icon }) => (
          <div key={id}>
            <button
              type="button"
              onClick={() => {
                onSelectTool(id);
                if (id === "markup") setMarkupOpen((o) => !o);
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                activeTool === id ? "bg-indigo-50 font-medium text-indigo-700" : "text-zinc-700 hover:bg-zinc-50",
              )}
            >
              <Icon className="size-4 shrink-0" />
              {label}
              {id === "markup" && (
                <ChevronRight
                  className={cn(
                    "ml-auto size-3.5 text-zinc-400 transition-transform",
                    markupOpen && "rotate-90",
                  )}
                />
              )}
            </button>

            {id === "markup" && markupOpen && (
              <div className="ml-4 mt-0.5 flex flex-col gap-0.5 border-l border-zinc-100 pl-2">
                {MARKUP_TOOLS.map(({ id: mId, label: mLabel, icon: MIcon }) => (
                  <button
                    key={mId}
                    type="button"
                    onClick={() => setActiveMarkup(mId)}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                      activeMarkup === mId
                        ? "bg-indigo-50 font-medium text-indigo-700"
                        : "text-zinc-600 hover:bg-zinc-50",
                    )}
                  >
                    <MIcon className="size-3.5 shrink-0" />
                    {mLabel}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-lg bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-500">
        Bản demo: chọn tool để xem trạng thái. Vẽ tự do, chỉnh DOM và lưu backend sẽ làm ở lượt
        tiếp theo.
      </div>
    </div>
  );
}
