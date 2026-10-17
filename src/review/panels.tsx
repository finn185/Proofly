import { useState } from "react";
import {
  Search,
  Filter,
  ChevronLeft,
  MessageSquare,
  ArrowLeftRight,
  Plus,
  Layers,
  FileText,
  Activity as ActivityIcon,
  CircleAlert,
  Inbox,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ISSUE_STATUS_LABEL,
  ISSUE_STATUS_STYLE,
  type ActivityEvent,
  type ChangeDraft,
  type DemoPage,
  type Issue,
  type ReviewVersion,
} from "@/review/types";

/* ===== Feedback ===== */

export function FeedbackPanel({
  issues,
  selectedIssueId,
  onSelectIssue,
}: {
  issues: Issue[];
  selectedIssueId: string | null;
  onSelectIssue: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | Issue["status"]>("all");
  const [detailIssue, setDetailIssue] = useState<Issue | null>(
    issues.find((i) => i.id === selectedIssueId) ?? null,
  );

  /* Chống hiển thị sót góp ý thuộc version khác khi danh sách đã lọc lại. */
  const currentDetail = detailIssue ? (issues.find((i) => i.id === detailIssue.id) ?? null) : null;

  if (currentDetail) {
    const detailIssue = currentDetail;
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 border-b border-zinc-100 px-3 py-2.5">
          <button
            type="button"
            onClick={() => setDetailIssue(null)}
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100"
            aria-label="Quay lại danh sách"
          >
            <ChevronLeft className="size-4" />
          </button>
          <p className="text-sm font-semibold text-zinc-900">
            {detailIssue.code} · {ISSUE_STATUS_LABEL[detailIssue.status]}
          </p>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <h4 className="text-sm font-medium leading-snug text-zinc-900">{detailIssue.title}</h4>
          <p className="mt-1 text-xs text-zinc-500">
            {detailIssue.author} · {detailIssue.createdAt} · {detailIssue.pagePath}
          </p>
          {detailIssue.anchorLabel && (
            <p className="mt-2 inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-600">
              <CircleAlert className="size-3" /> {detailIssue.anchorLabel}
            </p>
          )}
          <div className="mt-4 space-y-3">
            {detailIssue.comments.map((c) => (
              <div key={c.id} className="rounded-lg bg-zinc-50 p-2.5">
                <p className="text-xs font-semibold text-zinc-900">
                  {c.author}
                  <span className="ml-1.5 font-normal text-zinc-400">{c.createdAt}</span>
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-zinc-700">{c.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-lg border border-dashed border-zinc-200 p-3 text-xs text-zinc-500">
            Trả lời và đổi trạng thái sẽ bật sau khi nối backend (lượt tiếp theo).
          </div>
        </div>
      </div>
    );
  }

  const filtered = issues.filter(
    (i) =>
      i.title.toLowerCase().includes(query.toLowerCase()) &&
      (statusFilter === "all" || i.status === statusFilter),
  );

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-zinc-100 p-3">
        <div className="flex items-center gap-2 rounded-md bg-zinc-100 px-2.5">
          <Search className="size-3.5 text-zinc-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm góp ý…"
            className="w-full bg-transparent py-1.5 text-sm outline-none placeholder:text-zinc-400"
          />
        </div>
        <div className="flex items-center gap-1">
          <Filter className="size-3.5 text-zinc-400" />
          {(["all", "new", "in-progress", "in-review", "done", "reopened"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors",
                statusFilter === s
                  ? "bg-indigo-600 text-white"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200",
              )}
            >
              {s === "all" ? "Tất cả" : ISSUE_STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {filtered.length === 0 && (
          <div className="mt-10 flex flex-col items-center gap-2 text-center">
            <Inbox className="size-8 text-zinc-300" />
            <p className="text-sm text-zinc-500">Không có góp ý nào khớp bộ lọc.</p>
          </div>
        )}
        {filtered.map((issue) => (
          <button
            key={issue.id}
            type="button"
            onClick={() => {
              setDetailIssue(issue);
              onSelectIssue(issue.id);
            }}
            className="block w-full rounded-lg p-2.5 text-left transition-colors hover:bg-zinc-50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-400">{issue.code}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-medium ring-1",
                  ISSUE_STATUS_STYLE[issue.status],
                )}
              >
                {ISSUE_STATUS_LABEL[issue.status]}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-[13px] font-medium leading-snug text-zinc-900">
              {issue.title}
            </p>
            <p className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400">
              <span className="font-mono">{issue.pagePath}</span>
              <span className="inline-flex items-center gap-0.5">
                <MessageSquare className="size-3" /> {issue.comments.length}
              </span>
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ===== Changes ===== */

export function ChangesPanel({ changes }: { changes: ChangeDraft[] }) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-zinc-100 px-3 py-2.5">
        <p className="text-sm font-semibold text-zinc-900">Thay đổi</p>
        <p className="text-xs text-zinc-500">Nháp và đề xuất đã gửi</p>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {changes.length === 0 && (
          <div className="mt-10 flex flex-col items-center gap-2 text-center">
            <ArrowLeftRight className="size-8 text-zinc-300" />
            <p className="text-sm text-zinc-500">Chưa có thay đổi nào cho phiên bản này.</p>
          </div>
        )}
        {changes.map((c) => (
          <div key={c.id} className="rounded-lg p-2.5 hover:bg-zinc-50">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-zinc-900">{c.title}</p>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1",
                  c.status === "draft"
                    ? "bg-amber-50 text-amber-700 ring-amber-200"
                    : "bg-emerald-50 text-emerald-700 ring-emerald-200",
                )}
              >
                {c.status === "draft" ? "Nháp" : "Đã gửi"}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {c.kind === "text" ? "Văn bản" : `Kiểu · ${c.propertyName}`} · {c.pagePath}
              {c.issueCode ? ` · ${c.issueCode}` : ""}
            </p>
            <div className="mt-1.5 space-y-1 rounded-md bg-zinc-50 p-2 font-mono text-[11px] leading-relaxed">
              <p className="truncate text-rose-600 line-through decoration-rose-300">
                {c.before}
              </p>
              <p className="truncate text-emerald-700">{c.after}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="border-t border-zinc-100 p-3 text-xs text-zinc-500">
        Bật/tắt Before-After trên canvas sẽ làm sau khi có engine vẽ (lượt tiếp theo).
      </div>
    </div>
  );
}

/* ===== Versions ===== */

export function VersionsPanel({
  versions,
  selectedVersionId,
  onSelectVersion,
}: {
  versions: ReviewVersion[];
  selectedVersionId: string;
  onSelectVersion: (id: string) => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2.5">
        <div>
          <p className="text-sm font-semibold text-zinc-900">Versions</p>
          <p className="text-xs text-zinc-500">Timeline các bản review</p>
        </div>
        <button
          type="button"
          disabled
          className="flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-400"
          title="Chưa khả dụng ở bản demo"
        >
          <Plus className="size-3" /> New
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        <ol className="relative space-y-1 border-l border-zinc-200 pl-4">
          {versions.map((v) => (
            <li key={v.id} className="relative py-1">
              <span
                className={cn(
                  "absolute -left-[1.32rem] top-3.5 size-2.5 rounded-full ring-4 ring-white",
                  v.state === "in-review"
                    ? "bg-emerald-500"
                    : v.state === "draft"
                      ? "bg-amber-400"
                      : "bg-zinc-300",
                )}
              />
              <button
                type="button"
                onClick={() => onSelectVersion(v.id)}
                className={cn(
                  "block w-full rounded-lg p-2 text-left transition-colors",
                  v.id === selectedVersionId ? "bg-indigo-50" : "hover:bg-zinc-50",
                )}
              >
                <p className="text-[13px] font-medium text-zinc-900">
                  {v.title}
                  {v.isCurrent && (
                    <span className="ml-1.5 rounded bg-emerald-100 px-1 py-px text-[10px] font-semibold text-emerald-700">
                      Current
                    </span>
                  )}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{v.notes}</p>
                <p className="mt-1 text-[11px] text-zinc-400">
                  {v.createdBy} · {v.createdAt}
                </p>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ===== Pages ===== */

export function PagesPanel({
  pages,
  currentRoute,
  onNavigate,
}: {
  pages: DemoPage[];
  currentRoute: string;
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-zinc-100 px-3 py-2.5">
        <p className="text-sm font-semibold text-zinc-900">Pages</p>
        <p className="text-xs text-zinc-500">Các trang đã được ghi nhận của website demo</p>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {pages.map((p) => (
          <button
            key={p.path}
            type="button"
            onClick={() => onNavigate(p.path)}
            className={cn(
              "block w-full rounded-lg p-2.5 text-left transition-colors",
              currentRoute === p.path ? "bg-indigo-50" : "hover:bg-zinc-50",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-zinc-900">{p.title}</p>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1",
                  p.feedbackCount > 0
                    ? "bg-indigo-50 text-indigo-700 ring-indigo-200"
                    : "bg-zinc-50 text-zinc-400 ring-zinc-200",
                )}
              >
                <MessageSquare className="size-3" /> {p.feedbackCount}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-400">{p.path}</p>
            <p className="text-[11px] text-zinc-400">Kiểm tra lúc: {p.lastChecked}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ===== Activity ===== */

const ACTIVITY_ICON: Record<ActivityEvent["kind"], typeof ActivityIcon> = {
  "issue-created": MessageSquare,
  comment: MessageSquare,
  status: ArrowLeftRight,
  proposal: ArrowLeftRight,
  version: Layers,
  approval: FileText,
};

export function ActivityPanel({ events }: { events: ActivityEvent[] }) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-zinc-100 px-3 py-2.5">
        <p className="text-sm font-semibold text-zinc-900">Activity</p>
        <p className="text-xs text-zinc-500">Dòng thời gian sự kiện</p>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {events.map((e) => {
          const Icon = ACTIVITY_ICON[e.kind];
          return (
            <div key={e.id} className="flex gap-2.5 rounded-lg p-2 hover:bg-zinc-50">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-zinc-100 text-zinc-500">
                <Icon className="size-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] leading-snug text-zinc-900">
                  <span className="font-medium">{e.actor}</span> — {e.summary}
                </p>
                {e.detail && <p className="mt-0.5 text-xs text-zinc-500">{e.detail}</p>}
                <p className="mt-0.5 text-[11px] text-zinc-400">{e.at}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
