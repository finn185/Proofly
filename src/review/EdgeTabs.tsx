import { memo } from "react";
import { MessageSquare, Clock, Files, PanelRightClose, PanelRightOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PanelTab } from "@/review/types";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/menu";

const TABS = [
  { id: "feedback", label: "Feedback", caption: "Feedback", shortcut: "F", icon: MessageSquare },
  { id: "versions", label: "Versions", caption: "Versions", shortcut: "Shift + V", icon: Clock },
  { id: "pages", label: "Pages", caption: "Pages", shortcut: "Shift + P", icon: Files },
] as const;

const EdgeTabs = memo(function EdgeTabs({
  active,
  onSelect,
  counts,
  collapsed,
  onToggle,
}: {
  active: PanelTab | null;
  onSelect: (tab: PanelTab) => void;
  counts: Partial<Record<PanelTab, number>>;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <nav className="management-rail pointer-events-auto" aria-label="Side management rail">
      {!collapsed &&
        TABS.map(({ id, label, caption, shortcut, icon: Icon }) => (
          <Tooltip key={id}>
            <TooltipTrigger asChild>
              <button
                type="button"
                id={`review-tab-${id}`}
                aria-label={`${label} (${shortcut})`}
                aria-controls={active === id ? `review-panel-${id}` : undefined}
                aria-expanded={active === id}
                onClick={(e) => {
                  onSelect(id);
                  e.currentTarget.blur();
                }}
                className={cn("rail-button", active === id && "is-active")}
              >
                <Icon size={22} strokeWidth={1.8} />
                <span className="rail-caption">{caption}</span>
                {(counts[id] ?? 0) > 0 && <span className="rail-badge">{counts[id]}</span>}
              </button>
            </TooltipTrigger>
            <TooltipContent side="left">{caption} ({shortcut})</TooltipContent>
          </Tooltip>
        ))}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="rail-button rail-toggle"
            onClick={(e) => {
              onToggle();
              e.currentTarget.blur();
            }}
            aria-label={collapsed ? "Expand sidebar (\\)" : "Collapse sidebar (\\)"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelRightOpen size={16} /> : <PanelRightClose size={16} />}
          </button>
        </TooltipTrigger>
        <TooltipContent side="left">{collapsed ? "Expand sidebar (\\)" : "Collapse sidebar (\\)"}</TooltipContent>
      </Tooltip>
    </nav>
  );
});

export default EdgeTabs;
