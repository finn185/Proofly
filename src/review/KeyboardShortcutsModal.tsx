import { useState, useEffect } from "react";
import { X, Search, Command, MousePointer2, MessageSquare, Pencil, Type, Compass, Square, Circle, Pen, Highlighter, Clock, Files, Undo2, Redo2, Trash2 } from "lucide-react";
import FigmaArrowIcon from "./FigmaArrowIcon";

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  name: string;
  desc: string;
  keys: string[];
  category: "tools" | "shapes" | "panels" | "general";
  icon?: any;
}

const SHORTCUTS: ShortcutItem[] = [
  // Tools
  {
    name: "Select / Move",
    desc: "Chọn đối tượng, di chuyển pin & hình vẽ",
    keys: ["V"],
    category: "tools",
    icon: MousePointer2,
  },
  {
    name: "Inspect Mode",
    desc: "Chế độ kiểm tra & đo lường giao diện",
    keys: ["2"],
    category: "tools",
    icon: MousePointer2,
  },
  {
    name: "Hand / Browse Mode",
    desc: "Duyệt web tương tác, click link bình thường",
    keys: ["H"],
    category: "tools",
    icon: Compass,
  },
  {
    name: "Quick Browse (Hand Tool)",
    desc: "Giữ Space để lướt trang, nhả Space để quay lại công cụ cũ",
    keys: ["Space"],
    category: "tools",
    icon: Compass,
  },
  {
    name: "Comment Pin",
    desc: "Thả ghim bình luận trực tiếp lên vị trí website",
    keys: ["C"],
    category: "tools",
    icon: MessageSquare,
  },
  {
    name: "Edit Copy / Text",
    desc: "Chỉnh sửa nội dung & đề xuất text trực tiếp",
    keys: ["T"],
    category: "tools",
    icon: Type,
  },
  {
    name: "Draw / Markup Menu",
    desc: "Mở thanh công cụ vẽ chú thích",
    keys: ["M"],
    category: "tools",
    icon: Pencil,
  },

  // Shapes & Drawing
  {
    name: "Arrow",
    desc: "Vẽ mũi tên vector chỉ dẫn hướng",
    keys: ["A", "or", "L"],
    category: "shapes",
    icon: FigmaArrowIcon,
  },
  {
    name: "Rectangle",
    desc: "Vẽ khung chữ nhật bao quanh vùng cần chú ý",
    keys: ["R"],
    category: "shapes",
    icon: Square,
  },
  {
    name: "Circle / Oval",
    desc: "Vẽ hình tròn khoanh vùng đối tượng",
    keys: ["O"],
    category: "shapes",
    icon: Circle,
  },
  {
    name: "Pen (Freehand)",
    desc: "Bút vẽ tự do nét mảnh trên trang",
    keys: ["P"],
    category: "shapes",
    icon: Pen,
  },
  {
    name: "Highlighter",
    desc: "Dạ quang đánh dấu vùng nội dung",
    keys: ["U", "or", "⇧", "H"],
    category: "shapes",
    icon: Highlighter,
  },
  {
    name: "Constrain Ratio & Angle",
    desc: "Giữ Shift khi vẽ để khóa góc 45°/90° hoặc hình vuông 1:1",
    keys: ["⇧ Shift"],
    category: "shapes",
  },

  // Panels
  {
    name: "Feedback Panel",
    desc: "Mở / đóng danh sách phản hồi",
    keys: ["F"],
    category: "panels",
    icon: MessageSquare,
  },
  {
    name: "Versions Panel",
    desc: "Xem lịch sử các phiên bản & mốc duyệt",
    keys: ["⇧", "V"],
    category: "panels",
    icon: Clock,
  },
  {
    name: "Pages Panel",
    desc: "Xem danh sách các trang được đánh giá",
    keys: ["⇧", "P"],
    category: "panels",
    icon: Files,
  },
  {
    name: "Toggle Side Rail",
    desc: "Ẩn / hiện thanh dock bên phải để mở rộng không gian",
    keys: ["\\"],
    category: "panels",
  },

  // General & System
  {
    name: "Undo",
    desc: "Hoàn tác hành động gần nhất",
    keys: ["Ctrl", "Z"],
    category: "general",
    icon: Undo2,
  },
  {
    name: "Redo",
    desc: "Làm lại hành động vừa hoàn tác",
    keys: ["Ctrl", "⇧", "Z"],
    category: "general",
    icon: Redo2,
  },
  {
    name: "Delete Selected",
    desc: "Xóa pin hoặc nét vẽ đang được chọn",
    keys: ["Delete"],
    category: "general",
    icon: Trash2,
  },
  {
    name: "Deselect / Exit Tool",
    desc: "Quay về công cụ Select (V) hoặc hủy chọn đối tượng",
    keys: ["Esc"],
    category: "general",
  },
  {
    name: "Show Shortcuts",
    desc: "Mở bảng tra cứu phím tắt nhanh này",
    keys: ["?"],
    category: "general",
  },
];

const CATEGORIES = [
  { id: "all", label: "Tất cả (All)" },
  { id: "tools", label: "Công cụ (Tools)" },
  { id: "shapes", label: "Hình vẽ (Shapes)" },
  { id: "panels", label: "Bảng điều khiển (Panels)" },
  { id: "general", label: "Hệ thống (General)" },
] as const;

export default function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<string>("all");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredShortcuts = SHORTCUTS.filter((item) => {
    const matchesTab = activeTab === "all" || item.category === activeTab;
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.desc.toLowerCase().includes(query) ||
      item.keys.some((k) => k.toLowerCase().includes(query));
    return matchesTab && matchesSearch;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden z-10 flex flex-col max-h-[85vh]">
        {/* Header */}
        <header className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50/50">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-lg bg-[#EAF4FF] text-[#0055F4] flex items-center justify-center font-bold">
              <Command size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                Phím Tắt Figma Style
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-200">
                  Quick Shortcuts
                </span>
              </h2>
              <p className="text-xs text-zinc-500">
                Thao tác nhanh, trực quan &amp; chuẩn Figma trong không gian review
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-8 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Đóng bảng phím tắt"
          >
            <X size={18} />
          </button>
        </header>

        {/* Filter bar */}
        <div className="px-6 py-3 border-b border-zinc-100 flex flex-col sm:flex-row gap-3 items-center justify-between bg-white">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
            <input
              type="text"
              placeholder="Tìm phím tắt (c, comment, v, arrow)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-[#087BFF] focus:bg-white transition-all"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveTab(cat.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === cat.id
                    ? "bg-[#087BFF] text-white shadow-2xs"
                    : "text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Shortcuts List */}
        <div className="flex-1 overflow-y-auto p-6 divide-y divide-zinc-100">
          {filteredShortcuts.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 text-sm">
              Không tìm thấy phím tắt phù hợp với từ khóa "{search}"
            </div>
          ) : (
            filteredShortcuts.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={idx}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 hover:bg-zinc-50/60 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {Icon ? (
                      <div className="size-7 rounded-md bg-zinc-100 text-zinc-600 flex items-center justify-center shrink-0">
                        <Icon size={14} />
                      </div>
                    ) : (
                      <div className="size-7 rounded-md bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0 text-zinc-400 font-mono text-[10px]">
                        ✦
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-zinc-800 block truncate">
                        {item.name}
                      </span>
                      <span className="text-[11px] text-zinc-500 block truncate">
                        {item.desc}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((k, kIdx) =>
                      k === "or" ? (
                        <span key={kIdx} className="text-[10px] text-zinc-400 font-medium px-0.5">
                          hoặc
                        </span>
                      ) : (
                        <kbd
                          key={kIdx}
                          className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 text-[11px] font-semibold font-mono text-zinc-700 bg-zinc-100 border border-zinc-300 rounded shadow-2xs"
                        >
                          {k}
                        </kbd>
                      )
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <footer className="px-6 py-3 border-t border-zinc-100 bg-zinc-50/70 flex items-center justify-between text-xs text-zinc-500">
          <span>
            Nhấn <kbd className="px-1.5 py-0.5 font-mono text-[10px] font-bold bg-white border border-zinc-200 rounded">?</kbd> bất kỳ lúc nào để mở bảng tra cứu
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-medium rounded-md transition-colors cursor-pointer"
          >
            Đã hiểu (Esc)
          </button>
        </footer>
      </div>
    </div>
  );
}
