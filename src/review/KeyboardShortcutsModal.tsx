import { useState, useEffect, useRef } from "react";
import {
  X,
  Search,
  Command,
  MousePointer2,
  Scan,
  Hand,
  Compass,
  MessageSquarePlus,
  Type,
  Pencil,
  Square,
  Circle,
  Pen,
  Highlighter,
  Maximize2,
  MessageSquareText,
  History,
  Files,
  PanelRightClose,
  Undo2,
  Redo2,
  Trash2,
  CircleOff,
  Keyboard,
} from "lucide-react";
import FigmaArrowIcon from "./FigmaArrowIcon";

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface KeyCombo {
  keys: string[];
}

interface ShortcutItem {
  id: string;
  name: string;
  nameEn: string;
  desc: string;
  category: "tools" | "shapes" | "panels" | "general";
  combos: KeyCombo[];
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  badge?: {
    text: string;
    variant: "blue" | "amber" | "purple";
  };
}

const SHORTCUTS: ShortcutItem[] = [
  // Tools
  {
    id: "select",
    name: "Select / Move",
    nameEn: "Select & Move",
    desc: "Select elements, move comment pins and markup shapes",
    category: "tools",
    combos: [{ keys: ["V"] }],
    icon: MousePointer2,
  },
  {
    id: "select-element",
    name: "Select Element (DOM)",
    nameEn: "Select Element on Preview",
    desc: "Snap to any live DOM element (buttons, links, dropdown items) to attach context & comment",
    category: "tools",
    combos: [{ keys: ["E"] }],
    badge: { text: "Shift+Click to open menus", variant: "blue" },
    icon: Scan,
  },
  {
    id: "inspect",
    name: "Inspect Mode",
    nameEn: "Inspect Mode",
    desc: "Inspect layout, dimensions, and annotate elements",
    category: "tools",
    combos: [{ keys: ["2"] }],
    icon: Scan,
  },
  {
    id: "browse",
    name: "Browse Mode (Hand)",
    nameEn: "Browse Mode (Hand)",
    desc: "Interact with links and scroll the website normally",
    category: "tools",
    combos: [{ keys: ["H"] }, { keys: ["1"] }],
    icon: Hand,
  },
  {
    id: "quick-browse",
    name: "Quick Browse",
    nameEn: "Temporary Pan / Scroll",
    desc: "Hold Space to pan/scroll the page, release to return to your tool",
    category: "tools",
    combos: [{ keys: ["Space"] }],
    badge: { text: "Hold key", variant: "amber" },
    icon: Compass,
  },
  {
    id: "comment",
    name: "Comment Pin",
    nameEn: "Comment Pin",
    desc: "Drop a feedback pin or drag an area directly on the website",
    category: "tools",
    combos: [{ keys: ["C"] }, { keys: ["3"] }],
    icon: MessageSquarePlus,
  },
  {
    id: "text",
    name: "Edit Copy / Text",
    nameEn: "Edit Copy / Text",
    desc: "Click any text on the page to propose live copy changes",
    category: "tools",
    combos: [{ keys: ["T"] }],
    icon: Type,
  },
  {
    id: "markup-menu",
    name: "Draw / Markup Menu",
    nameEn: "Draw / Markup Menu",
    desc: "Open or toggle the drawing shapes and highlighter toolbar",
    category: "tools",
    combos: [{ keys: ["M"] }],
    icon: Pencil,
  },

  // Shapes & Drawing
  {
    id: "arrow",
    name: "Arrow",
    nameEn: "Directional Arrow",
    desc: "Draw a directional vector arrow on the canvas (A or L)",
    category: "shapes",
    combos: [{ keys: ["A"] }, { keys: ["L"] }],
    icon: FigmaArrowIcon,
  },
  {
    id: "rectangle",
    name: "Rectangle",
    nameEn: "Rectangle Box",
    desc: "Draw a rectangular box around an area of interest",
    category: "shapes",
    combos: [{ keys: ["R"] }],
    icon: Square,
  },
  {
    id: "circle",
    name: "Circle / Oval",
    nameEn: "Circle / Ellipse",
    desc: "Draw a circle or ellipse around an element",
    category: "shapes",
    combos: [{ keys: ["O"] }],
    icon: Circle,
  },
  {
    id: "pen",
    name: "Pen (Freehand)",
    nameEn: "Freehand Pen",
    desc: "Draw freehand strokes directly on the interface",
    category: "shapes",
    combos: [{ keys: ["P"] }],
    icon: Pen,
  },
  {
    id: "highlighter",
    name: "Highlighter",
    nameEn: "Highlighter",
    desc: "Highlight text blocks, buttons, or visual areas",
    category: "shapes",
    combos: [{ keys: ["U"] }, { keys: ["Shift", "H"] }],
    icon: Highlighter,
  },
  {
    id: "constrain",
    name: "Constrain Ratio & Angle",
    nameEn: "Lock Ratio & Angle",
    desc: "Hold Shift while drawing to lock 45°/90° angles or 1:1 square/circle",
    category: "shapes",
    combos: [{ keys: ["Shift"] }],
    badge: { text: "Hold while drawing", variant: "purple" },
    icon: Maximize2,
  },

  // Panels
  {
    id: "panel-feedback",
    name: "Feedback Panel",
    nameEn: "Feedback Panel",
    desc: "Open or close the feedback & task list panel",
    category: "panels",
    combos: [{ keys: ["F"] }],
    icon: MessageSquareText,
  },
  {
    id: "panel-versions",
    name: "Versions Panel",
    nameEn: "Versions Panel",
    desc: "View version history and review milestones",
    category: "panels",
    combos: [{ keys: ["Shift", "V"] }],
    icon: History,
  },
  {
    id: "panel-pages",
    name: "Pages Panel",
    nameEn: "Pages Panel",
    desc: "View and switch between audited website routes",
    category: "panels",
    combos: [{ keys: ["Shift", "P"] }],
    icon: Files,
  },
  {
    id: "panel-dock",
    name: "Toggle Side Rail",
    nameEn: "Toggle Side Rail",
    desc: "Collapse or expand the right dock to maximize canvas space",
    category: "panels",
    combos: [{ keys: ["\\"] }, { keys: ["Ctrl", "\\"] }],
    icon: PanelRightClose,
  },

  // General & System
  {
    id: "undo",
    name: "Undo",
    nameEn: "Undo",
    desc: "Undo the most recent action or markup stroke",
    category: "general",
    combos: [{ keys: ["Ctrl", "Z"] }],
    icon: Undo2,
  },
  {
    id: "redo",
    name: "Redo",
    nameEn: "Redo",
    desc: "Redo the previously undone action",
    category: "general",
    combos: [{ keys: ["Ctrl", "Shift", "Z"] }, { keys: ["Ctrl", "Y"] }],
    icon: Redo2,
  },
  {
    id: "delete",
    name: "Delete Selected",
    nameEn: "Delete Selected",
    desc: "Delete the currently selected pin or markup shape",
    category: "general",
    combos: [{ keys: ["Delete"] }, { keys: ["Backspace"] }],
    icon: Trash2,
  },
  {
    id: "deselect",
    name: "Deselect / Exit Tool",
    nameEn: "Deselect / Exit Tool",
    desc: "Return to the Select tool (V) or clear current selection",
    category: "general",
    combos: [{ keys: ["Esc"] }],
    icon: CircleOff,
  },
  {
    id: "shortcuts",
    name: "Show Shortcuts",
    nameEn: "Keyboard Shortcuts",
    desc: "Open or close this keyboard shortcuts reference modal",
    category: "general",
    combos: [{ keys: ["?"] }, { keys: ["Shift", "/"] }],
    icon: Keyboard,
  },
];

const CATEGORIES = [
  { id: "all", label: "All", labelEn: "All" },
  { id: "tools", label: "Tools", labelEn: "Tools" },
  { id: "shapes", label: "Shapes", labelEn: "Shapes" },
  { id: "panels", label: "Panels", labelEn: "Panels" },
  { id: "general", label: "General", labelEn: "General" },
] as const;

const CATEGORY_HEADERS: Record<string, { title: string; subtitle: string }> = {
  tools: {
    title: "Workspace Tools",
    subtitle: "Navigation, Select & Comment Tools",
  },
  shapes: {
    title: "Shapes & Markup",
    subtitle: "Drawing, Shapes & Highlighting",
  },
  panels: {
    title: "Workspace Panels",
    subtitle: "Sidebar Panels & Layouts",
  },
  general: {
    title: "General & Quick Actions",
    subtitle: "Actions, History & Shortcuts",
  },
};

function KeyCap({ keyName, isMac }: { keyName: string; isMac: boolean }) {
  let display = keyName;
  if (isMac) {
    if (keyName === "Ctrl") display = "⌘";
    else if (keyName === "Shift") display = "⇧";
    else if (keyName === "Alt") display = "⌥";
    else if (keyName === "Backspace") display = "⌫";
    else if (keyName === "Delete") display = "Del";
  } else {
    if (keyName === "Delete") display = "Del";
  }

  const isModifier = ["Ctrl", "Shift", "Alt", "⌘", "⇧", "⌥", "Space", "Backspace", "Del", "Esc"].includes(display);

  return (
    <kbd
      className={`inline-flex items-center justify-center min-w-[28px] h-[28px] px-2 text-xs font-mono font-semibold text-zinc-800 bg-white border border-zinc-200/90 border-b-[2.5px] border-b-zinc-300 rounded-md shadow-[0_1px_2px_rgba(0,0,0,0.06)] select-none transition-transform hover:-translate-y-0.5 active:translate-y-0 ${
        isModifier ? "text-[11px] font-medium" : ""
      }`}
    >
      {display}
    </kbd>
  );
}

function KeyComboView({ combo, isMac }: { combo: KeyCombo; isMac: boolean }) {
  return (
    <div className="inline-flex items-center gap-1">
      {combo.keys.map((k, idx) => (
        <span key={idx} className="inline-flex items-center gap-1">
          {idx > 0 && <span className="text-zinc-400 text-xs font-bold leading-none select-none">+</span>}
          <KeyCap keyName={k} isMac={isMac} />
        </span>
      ))}
    </div>
  );
}

function ShortcutRow({ item, isMac }: { item: ShortcutItem; isMac: boolean }) {
  const Icon = item.icon;

  return (
    <div className="group p-2.5 sm:px-3 rounded-xl hover:bg-zinc-50 flex items-center justify-between gap-4 transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        <div className="size-8 rounded-lg bg-zinc-100 text-zinc-700 border border-zinc-200/70 flex items-center justify-center shrink-0 group-hover:bg-[#EAF4FF] group-hover:text-[#087BFF] group-hover:border-blue-200 transition-colors">
          <Icon size={16} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-semibold text-zinc-800 truncate">
              {item.name}
            </span>
            {item.badge && (
              <span
                className={`text-[10px] font-medium px-1.5 py-0.5 rounded-md border ${
                  item.badge.variant === "amber"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : item.badge.variant === "purple"
                    ? "bg-purple-50 text-purple-700 border-purple-200"
                    : "bg-blue-50 text-blue-700 border-blue-200"
                }`}
              >
                {item.badge.text}
              </span>
            )}
          </div>
          <span className="text-[11px] sm:text-xs text-zinc-500 block truncate">
            {item.desc}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
        {item.combos.map((combo, cIdx) => (
          <span key={cIdx} className="inline-flex items-center gap-1.5">
            {cIdx > 0 && (
              <span className="text-[10px] font-semibold text-zinc-400 bg-zinc-100 px-1.5 py-0.5 rounded text-center select-none uppercase tracking-wide">
                or
              </span>
            )}
            <KeyComboView combo={combo} isMac={isMac} />
          </span>
        ))}
      </div>
    </div>
  );
}

export default function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<string>("all");
  const [isMac, setIsMac] = useState<boolean>(() => {
    if (typeof window !== "undefined" && typeof navigator !== "undefined") {
      return /mac|iphone|ipad|ipod/i.test(navigator.userAgent || navigator.platform);
    }
    return false;
  });

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (search) {
          setSearch("");
        } else {
          onClose();
        }
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, search]);

  if (!isOpen) return null;

  const query = search.trim().toLowerCase();

  const filteredShortcuts = SHORTCUTS.filter((item) => {
    const matchesTab = activeTab === "all" || item.category === activeTab;
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.nameEn.toLowerCase().includes(query) ||
      item.desc.toLowerCase().includes(query) ||
      item.combos.some((c) =>
        c.keys.some((k) => {
          const kLower = k.toLowerCase();
          return kLower.includes(query) || (kLower === "ctrl" && (query === "cmd" || query === "command"));
        })
      );
    return matchesTab && matchesSearch;
  });

  // Unique categories in current results
  const categoriesInResults = Array.from(
    new Set(filteredShortcuts.map((s) => s.category))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 animate-fade-in">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div
        className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden z-10 flex flex-col max-h-[85vh] animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-zinc-100 bg-zinc-50/60">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-xl bg-[#EAF4FF] text-[#0055F4] flex items-center justify-center font-bold shadow-2xs">
              <Command size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-zinc-900">
                  Keyboard Shortcuts
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-200">
                  Quick Reference
                </span>
              </div>
              <p className="text-xs text-zinc-500">
                Fast, intuitive shortcuts for navigating and annotating in the review workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* OS Switcher */}
            <div className="hidden sm:flex items-center bg-zinc-100 p-0.5 rounded-lg border border-zinc-200/80 text-xs font-medium">
              <button
                type="button"
                onClick={() => setIsMac(true)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  isMac
                    ? "bg-white text-zinc-900 shadow-2xs font-semibold"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
                title="Show macOS keys (⌘, ⌥, ⇧)"
              >
                <span>⌘</span>
                <span>Mac</span>
              </button>
              <button
                type="button"
                onClick={() => setIsMac(false)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  !isMac
                    ? "bg-white text-zinc-900 shadow-2xs font-semibold"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
                title="Show Windows keys (Ctrl, Alt, Shift)"
              >
                <span>⊞</span>
                <span>Windows</span>
              </button>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="size-8 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close keyboard shortcuts"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Filter bar: Search + Category Pills */}
        <div className="p-4 sm:p-5 border-b border-zinc-100 bg-white space-y-3">
          {/* Search Input */}
          <div className="relative w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-zinc-400" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search shortcuts or tools (e.g. comment, v, arrow, undo, c)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-9 py-2 text-xs sm:text-sm bg-zinc-50 border border-zinc-200/90 rounded-xl text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#087BFF] focus:bg-white focus:ring-2 focus:ring-[#087BFF]/10 transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 size-5 rounded-full bg-zinc-200/70 hover:bg-zinc-300 text-zinc-600 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Category Tabs: Using flex-wrap to completely eliminate horizontal scrollbar clipping */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((cat) => {
              const count =
                cat.id === "all"
                  ? SHORTCUTS.length
                  : SHORTCUTS.filter((s) => s.category === cat.id).length;
              const isActive = activeTab === cat.id;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveTab(cat.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? "bg-[#087BFF] text-white shadow-2xs font-semibold"
                      : "text-zinc-600 hover:text-zinc-900 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200/60"
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-zinc-200/80 text-zinc-600"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Shortcuts List: Grouped by category with tactile keycaps */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 [scrollbar-width:thin] [scrollbar-color:#d4d4d8_transparent]">
          {filteredShortcuts.length === 0 ? (
            <div className="py-14 text-center">
              <div className="size-12 rounded-2xl bg-zinc-100 text-zinc-400 flex items-center justify-center mx-auto mb-3">
                <Search size={22} />
              </div>
              <p className="text-sm font-semibold text-zinc-700 mb-1">
                No matching shortcuts found
              </p>
              <p className="text-xs text-zinc-500 mb-4">
                No results for "{search}". Try a different keyword.
              </p>
              <button
                type="button"
                onClick={() => setSearch("")}
                className="px-3.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : activeTab === "all" && !query ? (
            // Grouped view for "All" tab when not searching
            categoriesInResults.map((catId) => {
              const headerInfo = CATEGORY_HEADERS[catId] || {
                title: catId.toUpperCase(),
                subtitle: "",
              };
              const items = filteredShortcuts.filter((s) => s.category === catId);

              return (
                <section key={catId} className="space-y-2">
                  <div className="flex items-center justify-between pb-1 px-1 border-b border-zinc-100">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                        {headerInfo.title}
                      </h3>
                      <span className="text-[11px] text-zinc-400 font-normal hidden sm:inline">
                        • {headerInfo.subtitle}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-zinc-400 bg-zinc-100 px-2 py-0.5 rounded-full">
                      {items.length}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {items.map((item) => (
                      <ShortcutRow key={item.id} item={item} isMac={isMac} />
                    ))}
                  </div>
                </section>
              );
            })
          ) : (
            // Flat list for specific category or search results
            <div className="space-y-1">
              {query && (
                <div className="text-xs font-medium text-zinc-500 px-2 pb-2">
                  Found <strong className="text-zinc-800">{filteredShortcuts.length}</strong> matching shortcuts:
                </div>
              )}
              {filteredShortcuts.map((item) => (
                <ShortcutRow key={item.id} item={item} isMac={isMac} />
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="px-5 sm:px-6 py-3.5 border-t border-zinc-100 bg-zinc-50/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <span>Tip: Press</span>
            <kbd className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 text-[11px] font-mono font-bold bg-white border border-zinc-200 border-b-[2px] border-b-zinc-300 rounded shadow-2xs text-zinc-700">
              ?
            </kbd>
            <span>anytime to open this shortcuts reference</span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <span className="text-[11px] text-zinc-400 hidden sm:inline">
              Showing {filteredShortcuts.length} of {SHORTCUTS.length} shortcuts
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
            >
              Got it (Esc)
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
