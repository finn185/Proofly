import {
  Wrench,
  MessageSquare,
  GitBranch,
  Layers,
  FileText,
  Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PanelTab } from "@/review/types";

interface EdgeTabsProps {
  active: PanelTab | null;
  onSelect: (tab: PanelTab) => void;
  counts: Partial<Record<PanelTab, number>>;
}

const TABS: { id: PanelTab; label: string; icon: typeof Wrench; group: number }[] = [
  { id: "tools", label: "Tools", icon: Wrench, group: 0 },
  { id: "feedback", label: "Feedback", icon: MessageSquare, group: 1 },
  { id: "changes", label: "Changes", icon: GitBranch, group: 1 },
  { id: "versions", label: "Versions", icon: Layers, group: 2 },
  { id: "pages", label: "Pages", icon: FileText, group: 2 },
  { id: "activity", label: "Activity", icon: Activity, group: 2 },
];

export default function EdgeTabs({ active, onSelect, counts }: EdgeTabsProps) {
  let lastGroup = TABS[0].group;

  return (
    <nav
      className="pointer-events-auto z-20 flex w-[4.5rem] shrink-0 flex-col items-center gap-1 rounded-xl border border-zinc-200 bg-white py-2 shadow-md"
      aria-label="Panel review"
    >
      {TABS.map(({ id, label, icon: Icon, group }) => {
        const showDivider = group !== lastGroup && id !== "tools";
        lastGroup = group;
        const isActive = active === id;
        const count = counts[id];

        return (
          <div key={id} className="flex w-full flex-col items-center">
            {showDivider && <div className="my-1 h-px w-8 bg-zinc-100" />}
            <button
              type="button"
              onClick={() => onSelect(id)}
              aria-pressed={isActive}
              className={cn(
                "flex w-[4rem] flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium transition-colors",
                isActive
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800",
              )}
            >
              <span className="relative">
                <Icon className={cn("size-[18px]", isActive && "text-indigo-600")} />
                {typeof count === "number" && count > 0 && (
                  <span
                    className={cn(
                      "absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold ring-2 ring-white",
                      id === "feedback" || id === "changes"
                        ? "bg-indigo-600 text-white"
                        : "bg-zinc-200 text-zinc-600",
                    )}
                  >
                    {count}
                  </span>
                )}
              </span>
              {label}
            </button>
          </div>
        );
      })}
    </nav>
  );
}
