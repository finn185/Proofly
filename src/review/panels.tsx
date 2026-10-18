import { useState } from "react";
import { Check, MessageSquare, Search, FileText, Clock, GitBranch } from "lucide-react";
import { cn } from "@/lib/utils";
import PanelShell, { PanelEmpty } from "@/review/PanelShell";
import type { ActivityEvent, ChangeDraft, DemoPage, ReviewVersion } from "@/review/types";

function Avatar({ name }: { name: string }) {
  return <span className="panel-avatar" aria-label={name}>{name.slice(0, 2).toUpperCase()}</span>;
}

export { default as FeedbackPanel } from "@/review/FeedbackPanel";

export function ActivityPanel({ events, onClose }: { events: ActivityEvent[]; onClose?: () => void }) {
  const [filter, setFilter] = useState("all");
  const filtered = events.filter((event) => filter === "all" || (filter === "comments" ? event.kind === "comment" || event.kind === "issue-created" : filter === "edits" ? event.kind === "proposal" : event.kind === "version" || event.kind === "approval" || event.kind === "status"));
  return <PanelShell title="Activity" description="Theo dõi các cập nhật của nhóm" count={events.length} onClose={onClose}>
    <div className="panel-toolbar"><div className="panel-filters">{[["all", "Tất cả"], ["comments", "Góp ý"], ["edits", "Chỉnh sửa"], ["system", "Hệ thống"]].map(([id, label]) => <button key={id} type="button" className={cn("panel-filter", filter === id && "is-active")} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div></div>
    <div className="panel-content p-4">{filtered.length === 0 && <PanelEmpty>Chưa có hoạt động trong mục này.</PanelEmpty>}{filtered.map((event) => <div key={event.id} className="flex gap-3 border-b border-zinc-100 py-4 first:pt-0 last:border-0"><Avatar name={event.actor} /><div className="min-w-0"><p className="text-xs leading-5"><span className="font-semibold">{event.actor}</span> <span className="text-zinc-600">{event.summary}</span></p>{event.detail && <p className="mt-1 text-[11px] leading-5 text-zinc-500">{event.detail}</p>}<p className="mt-2 text-[10px] text-zinc-400">{event.at}</p></div></div>)}</div>
  </PanelShell>;
}

export function ChangesPanel({ changes, onClose }: { changes: ChangeDraft[]; onClose?: () => void }) {
  return <PanelShell title="Changes" description="Xem lại các đề xuất trước và sau chỉnh sửa" count={changes.length} onClose={onClose}>
    <div className="panel-content p-3 space-y-2">{changes.length === 0 && <PanelEmpty>Chưa có đề xuất trong phiên bản này.</PanelEmpty>}{changes.map((change) => <article key={change.id} className="panel-card"><div className="flex items-start gap-2"><p className="flex-1 text-xs font-semibold leading-5">{change.title}</p><span className={cn("panel-status", change.status === "draft" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700")}>{change.status === "draft" ? "Nháp" : "Đã gửi"}</span></div><p className="mt-1 text-[10px] text-zinc-400">{change.kind === "text" ? "Văn bản" : "Giao diện"} · {change.pagePath}</p><div className="mt-3 overflow-hidden rounded-lg border border-zinc-100 text-xs"><div className="bg-rose-50/60 px-3 py-2"><p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-rose-400">Trước</p><p className="break-words text-rose-700 line-through">{change.before}</p></div><div className="bg-emerald-50/60 px-3 py-2"><p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-emerald-500">Sau</p><p className="break-words text-emerald-700">{change.after}</p></div></div></article>)}</div>
  </PanelShell>;
}

export function VersionsPanel({ versions, selectedVersionId, onSelectVersion, onClose }: { versions: ReviewVersion[]; selectedVersionId: string; onSelectVersion: (id: string) => void; onClose?: () => void }) {
  return <PanelShell title="Versions" description="Chuyển giữa các phiên bản duyệt" count={versions.length} onClose={onClose}>
    <div className="panel-content p-3 space-y-2">{versions.map((version) => <button key={version.id} type="button" onClick={() => onSelectVersion(version.id)} aria-pressed={version.id === selectedVersionId} className={cn("panel-card panel-selectable", version.id === selectedVersionId && "is-selected")}><div className="flex items-center gap-2"><GitBranch className="size-4 text-zinc-400" /><span className="flex-1 text-xs font-semibold">{version.title}</span>{version.isCurrent && <span className="panel-status bg-emerald-50 text-emerald-700">Hiện tại</span>}{version.id === selectedVersionId && <Check className="size-4 text-violet-600" />}</div><p className="mt-2 text-xs leading-5 text-zinc-500">{version.notes}</p><p className="mt-3 flex items-center gap-1.5 text-[10px] text-zinc-400"><Clock className="size-3" />{version.createdBy} · {version.createdAt}</p></button>)}</div>
    <footer className="panel-footer">Phiên bản lịch sử chỉ hỗ trợ xem lại</footer>
  </PanelShell>;
}

export function PagesPanel({ pages, currentRoute, onNavigate, onClose }: { pages: DemoPage[]; currentRoute: string; onNavigate: (path: string) => void; onClose?: () => void }) {
  const [query, setQuery] = useState("");
  const filtered = pages.filter((page) => `${page.title} ${page.path}`.toLowerCase().includes(query.toLowerCase().trim()));
  return <PanelShell title="Pages" description="Điều hướng các trang trong website" count={pages.length} onClose={onClose}>
    <div className="panel-toolbar"><label className="panel-search"><Search className="size-3.5" /><input aria-label="Tìm trang" placeholder="Tìm tên hoặc đường dẫn…" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
    <div className="panel-content p-3 space-y-2">{filtered.length === 0 && <PanelEmpty>Không tìm thấy trang phù hợp.</PanelEmpty>}{filtered.map((page) => <button key={page.path} type="button" className={cn("panel-card panel-selectable flex items-center gap-3", currentRoute === page.path && "is-selected")} aria-current={currentRoute === page.path ? "page" : undefined} onClick={() => onNavigate(page.path)}><FileText className="size-4 shrink-0 text-zinc-400" /><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{page.title}</p><p className="mt-1 truncate text-[11px] text-zinc-400">{page.path}</p></div>{page.feedbackCount > 0 && <span className="flex items-center gap-1 text-[10px] text-zinc-500"><MessageSquare className="size-3" />{page.feedbackCount}</span>}{currentRoute === page.path && <Check className="size-4 text-violet-600" />}</button>)}</div>
  </PanelShell>;
}
