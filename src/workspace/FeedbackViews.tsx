import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ChevronRight,
  ExternalLink,
  Globe,
  Grid,
  List,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Plus,
  Send,
  Trash2,
  X,
  Check,
  Tag,
} from "lucide-react";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import type { CommentAttachment, Issue, IssueStatus, UserRole } from "@/review/types";
import {
  addIssueComment,
  deleteIssue,
  batchSetIssueStatus,
  batchDeleteIssues,
  ISSUE_STATES,
  setIssueStatus,
  updateIssue,
  getProjectRole,
  canManageProject,
  type Project,
  type ProjectMember,
} from "./store";
import { useAuth } from "@/lib/AuthContext";
import { uploadImage } from "@/lib/upload";
import {
  ActionItem,
  ActionMenu,
  Avatar,
  Badge,
  SearchField,
  statusLabels,
} from "./WorkspaceUI";
import ProjectThumbnail from "./ProjectThumbnail";

export function IssuesFullTable({
  issues,
  onSelectIssue,
  currentPage,
  pageSize = 8,
  onPageChange,
}: {
  issues: Issue[];
  onSelectIssue: (issue: Issue) => void;
  currentPage: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const pages = Math.max(1, Math.ceil(issues.length / pageSize));
  const page = Math.min(currentPage, pages);
  const visible = issues.slice((page - 1) * pageSize, page * pageSize);
  const toggle = (id: string) =>
    setSelected((ids) =>
      ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id],
    );
  return (
    <div className="ws-table-card">
      {selected.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 16px",
            background: "#EFF6FF",
            borderBottom: "1px solid #BFDBFE",
            fontSize: 12.5,
            color: "#1E40AF",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
            <span>
              {selected.length} issue{selected.length > 1 ? "s" : ""} selected
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              className="ws-sub-btn"
              style={{
                fontSize: 12,
                height: 28,
                padding: "0 10px",
                backgroundColor: "#FFFFFF",
                color: "#15803D",
                borderColor: "#BBF7D0",
              }}
              onClick={async () => {
                await batchSetIssueStatus(selected, "done");
                setSelected([]);
              }}
            >
              <Check size={13} />
              Resolve
            </button>
            <button
              type="button"
              className="ws-sub-btn"
              style={{
                fontSize: 12,
                height: 28,
                padding: "0 10px",
                backgroundColor: "#FFFFFF",
                color: "#D97706",
                borderColor: "#FDE68A",
              }}
              onClick={async () => {
                await batchSetIssueStatus(selected, "in-progress");
                setSelected([]);
              }}
            >
              In Progress
            </button>
            <button
              type="button"
              className="ws-sub-btn"
              style={{
                fontSize: 12,
                height: 28,
                padding: "0 10px",
                backgroundColor: "#FFFFFF",
                color: "#7C3AED",
                borderColor: "#DDD6FE",
              }}
              onClick={async () => {
                await batchSetIssueStatus(selected, "in-review");
                setSelected([]);
              }}
            >
              In Review
            </button>
            <button
              type="button"
              className="ws-sub-btn"
              style={{
                fontSize: 12,
                height: 28,
                padding: "0 10px",
                backgroundColor: "#FFFFFF",
                color: "#DC2626",
                borderColor: "#FECACA",
              }}
              onClick={async () => {
                if (window.confirm(`Delete ${selected.length} selected issue(s)?`)) {
                  await batchDeleteIssues(selected);
                  setSelected([]);
                }
              }}
            >
              <Trash2 size={13} />
              Delete
            </button>
            <button
              type="button"
              className="ws-icon-button"
              style={{ width: 26, height: 26 }}
              title="Deselect all"
              onClick={() => setSelected([])}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
      <div className="ws-table-scroll">
        <table className="ws-reference-table ws-feedback-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Select all visible issues"
                  checked={
                    visible.length > 0 &&
                    visible.every((issue) => selected.includes(issue.id))
                  }
                  onChange={(event) =>
                    setSelected(
                      event.target.checked
                        ? visible.map((issue) => issue.id)
                        : [],
                    )
                  }
                />
              </th>
              <th>ID</th>
              <th>Title</th>
              <th>Page</th>
              <th>Priority</th>
              <th>Reporter</th>
              <th>Status</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((issue) => (
              <tr
                key={issue.id}
                className={selected.includes(issue.id) ? "is-selected" : ""}
                onClick={() => onSelectIssue(issue)}
              >
                <td onClick={(event) => event.stopPropagation()}>
                  <input
                    type="checkbox"
                    aria-label={`Select ${issue.code}`}
                    checked={selected.includes(issue.id)}
                    onChange={() => toggle(issue.id)}
                  />
                </td>
                <td className="ws-muted">{issue.code}</td>
                <td>
                  <button
                    className="ws-table-title"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectIssue(issue);
                    }}
                  >
                    {issue.title}
                  </button>
                </td>
                <td className="ws-muted">{issue.pagePath}</td>
                <td>
                  <Badge value={issue.priority} />
                </td>
                <td>
                  <span className="ws-person">
                    <Avatar name={issue.author} />
                    {issue.author}
                  </span>
                </td>
                <td>
                  <Badge value={issue.status} />
                </td>
                <td onClick={(event) => event.stopPropagation()}>
                  <ActionMenu
                    label={`Actions for ${issue.code}`}
                    trigger={<MoreHorizontal size={17} />}
                  >
                    <ActionItem onSelect={() => onSelectIssue(issue)}>
                      Inspect details
                    </ActionItem>
                    {ISSUE_STATES.map((status) => (
                      <ActionItem
                        key={status}
                        onSelect={() => setIssueStatus(issue.id, status)}
                      >
                        Move to {statusLabels[status]}
                      </ActionItem>
                    ))}
                  </ActionMenu>
                </td>
              </tr>
            ))}
            {!visible.length && (
              <tr>
                <td colSpan={8} className="ws-table-empty">
                  No feedback matches these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {issues.length > pageSize && (
        <div className="ws-table-pagination">
          <span>
            {(page - 1) * pageSize + 1}–
            {Math.min(page * pageSize, issues.length)} of {issues.length} issues
          </span>
          <button
            className="ws-sub-btn"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </button>
          <button
            className="ws-sub-btn"
            disabled={page >= pages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

type DrawerProps = {
  issue: Issue | null;
  project: Project;
  members: ProjectMember[];
  onClose: () => void;
  onStatusChange: (status: IssueStatus) => void;
  onUpdateIssue: (updates: Partial<Issue>) => void;
  onAddComment: (comment: {
    author: string;
    authorRole: UserRole;
    body: string;
    attachments?: CommentAttachment[];
  }) => void;
};

export function TaskDetailDrawer({
  issue,
  project,
  members,
  onClose,
  onStatusChange,
  onUpdateIssue,
  onAddComment,
}: DrawerProps) {
  const { user, profile } = useAuth();
  const authorName = profile?.name || user?.user_metadata?.name || user?.email?.split("@")[0] || "Reviewer";
  const userRole = getProjectRole(project, members, user?.id, user?.email);

  const [reply, setReply] = useState("");
  const [attachments, setAttachments] = useState<CommentAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [notes, setNotes] = useState("");
  const [tag, setTag] = useState("");
  const [tab, setTab] = useState("comments");
  const closeRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  useEscapeDismiss(!!issue, onClose, ESCAPE_PRIORITY.modal);
  useEffect(() => {
    setReply("");
    setAttachments([]);
    setNotes(issue?.devNotes || "");
    setTag("");
    setTab("comments");
    if (!issue) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [issue?.id]);

  async function handleAttachFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || uploading) return;
    if (files.length + attachments.length > 3) {
      alert("Maximum 3 images per comment.");
      return;
    }
    const invalid = files.find(
      (file) =>
        !["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"].includes(file.type.toLowerCase()) ||
        file.size > 10 * 1024 * 1024
    );
    if (invalid) {
      alert("Images must be PNG, JPG, WebP, or GIF, max 10MB each.");
      return;
    }
    setUploading(true);
    try {
      const uploaded = await Promise.all(
        files.map(async (file) => {
          const res = await uploadImage(file, { bucket: "attachments" });
          return {
            id: res.id || crypto.randomUUID(),
            name: res.name || file.name,
            url: res.url,
            size: res.size || file.size,
            mimeType: res.mimeType || file.type,
            createdAt: res.createdAt || new Date().toISOString(),
          };
        })
      );
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err: any) {
      alert(err?.message || "Failed to upload image attachment.");
    } finally {
      setUploading(false);
    }
  }
  if (!issue) return null;
  const portal = project.token
    ? `/r/${project.token}?issueId=${encodeURIComponent(issue.id)}`
    : `/review?issueId=${encodeURIComponent(issue.id)}`;
  return (
    <aside
      className="ws-task-drawer ws-inspector"
      aria-label={`Task inspector: ${issue.title}`}
    >
      <header className="ws-inspector-header">
        <span>{issue.code}</span>
        <div>
          {(canManageProject(userRole) || issue.author === authorName) && (
            <button
              className="ws-icon-button"
              aria-label="Delete issue"
              onClick={async () => {
                if (window.confirm("Delete this issue and its comments?")) {
                  try {
                    await deleteIssue(issue.id);
                    onClose();
                  } catch (err: any) {
                    alert(err?.message || "Failed to delete issue.");
                  }
                }
              }}
            >
              <Trash2 size={15} />
            </button>
          )}
          <button
            ref={closeRef}
            className="ws-icon-button"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={18} />
          </button>
        </div>
      </header>
      <div className="ws-inspector-content">
        <h2>{issue.title}</h2>
        <Link className="ws-inspector-path" to={portal}>
          <Globe size={13} />
          {issue.pagePath}
          <ExternalLink size={12} />
        </Link>
        <div className="ws-inspector-reporter">
          <Avatar name={issue.author} />
          <span>
            Reported {issue.createdAt} by <strong>{issue.author}</strong>
          </span>
        </div>
        <div className="ws-inspector-controls">
          <select
            aria-label="Issue status"
            value={issue.status}
            onChange={(event) =>
              onStatusChange(event.target.value as IssueStatus)
            }
          >
            {[
              ...ISSUE_STATES,
              ...(issue.status === "reopened" ? ["reopened"] : []),
            ].map((status) => (
              <option key={status} value={status}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
          <select
            aria-label="Issue priority"
            value={issue.priority}
            onChange={(event) =>
              onUpdateIssue({
                priority: event.target.value as Issue["priority"],
              })
            }
          >
            {["high", "medium", "low"].map((priority) => (
              <option key={priority} value={priority}>
                {priority[0].toUpperCase() + priority.slice(1)}
              </option>
            ))}
          </select>
        </div>
        {issue.description && (
          <p className="ws-inspector-description">{issue.description}</p>
        )}
        <details className="ws-inspector-preview">
          <summary>Website preview</summary>
          <ProjectThumbnail project={project} linked={false} />
        </details>
        <Link
          className="ws-btn-primary ws-btn-block ws-jump-button"
          to={portal}
        >
          Jump to Live Element <ExternalLink size={14} />
        </Link>
        <div className="ws-tabs-bar-clean ws-inspector-tabs">
          <button
            className={`ws-tab-btn ${tab === "comments" ? "is-active" : ""}`}
            onClick={() => setTab("comments")}
          >
            Comments{" "}
            <span className="ws-tab-counter">{issue.comments.length}</span>
          </button>
          <button
            className={`ws-tab-btn ${tab === "activity" ? "is-active" : ""}`}
            onClick={() => setTab("activity")}
          >
            Activity
          </button>
          <button
            className={`ws-tab-btn ${tab === "notes" ? "is-active" : ""}`}
            onClick={() => setTab("notes")}
          >
            Developer notes
          </button>
        </div>
        {tab === "comments" ? (
          <div className="ws-inspector-comments">
            {issue.comments.map((comment) => (
              <article key={comment.id}>
                <Avatar name={comment.author} />
                <div>
                  <header>
                    <strong>{comment.author}</strong>
                    <time>{comment.createdAt}</time>
                  </header>
                  <p>{comment.body}</p>
                  {comment.attachments && comment.attachments.length > 0 && (
                    <div className="ws-comment-attachments">
                      {comment.attachments.map((attachment) => (
                        <a
                          key={attachment.id}
                          href={attachment.url}
                          target="_blank"
                          rel="noreferrer"
                          className="ws-comment-attachment-card"
                          title={`Open ${attachment.name}`}
                        >
                          <img src={attachment.url} alt={attachment.name} />
                          <span>{attachment.name}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ))}
            {!issue.comments.length && (
              <p className="ws-muted">No comments yet.</p>
            )}
            <form
              className="ws-comment-compose"
              onSubmit={(event) => {
                event.preventDefault();
                if (reply.trim() || attachments.length > 0) {
                  onAddComment({
                    author: authorName,
                    authorRole: userRole,
                    body: reply.trim(),
                    attachments: attachments.length ? attachments : undefined,
                  });
                  setReply("");
                  setAttachments([]);
                }
              }}
            >
              <textarea
                aria-label="Add a comment"
                placeholder="Add a comment or attach images..."
                value={reply}
                onChange={(event) => setReply(event.target.value)}
              />
              {attachments.length > 0 && (
                <div className="ws-draft-attachments">
                  {attachments.map((att) => (
                    <div key={att.id} className="ws-draft-attachment-chip">
                      <img src={att.url} alt={att.name} />
                      <span title={att.name}>{att.name}</span>
                      <button
                        type="button"
                        aria-label="Remove attachment"
                        onClick={() =>
                          setAttachments((prev) =>
                            prev.filter((a) => a.id !== att.id)
                          )
                        }
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="ws-comment-compose-actions">
                <button
                  type="button"
                  className="ws-sub-btn ws-btn-attach"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach images (PNG, JPG, WebP, GIF)"
                >
                  <Paperclip size={14} />
                  <span>Attach</span>
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  style={{ display: "none" }}
                  onChange={handleAttachFiles}
                />
                <button
                  className="ws-btn-primary"
                  type="submit"
                  disabled={!reply.trim() && !attachments.length}
                  aria-label="Send comment"
                >
                  <Send size={15} /> Comment
                </button>
              </div>
            </form>
          </div>
        ) : tab === "activity" ? (
          <div className="ws-inspector-activity">
            <p>
              <strong>{issue.author}</strong> reported this issue{" "}
              <span>{issue.createdAt}</span>.
            </p>
            {issue.editedAt && (
              <p>
                Issue updated <span>{issue.editedAt}</span>.
              </p>
            )}
            {issue.comments.map((comment) => (
              <p key={comment.id}>
                <strong>{comment.author}</strong> added a comment{" "}
                <span>{comment.createdAt}</span>.
              </p>
            ))}
          </div>
        ) : null}
        {tab === "notes" && (
          <section className="ws-inspector-details">
            <div className="ws-notes-card">
              <div className="ws-notes-meta-bar">
                <span className="ws-notes-label">Element type</span>
                <span className="ws-chip-badge">
                  {issue.category}
                  {issue.type && ` · ${issue.type}`}
                </span>
              </div>

              <div className="ws-notes-field-group">
                <div className="ws-field-header">
                  <span className="ws-notes-label">Tags</span>
                  <span className="ws-field-counter">
                    {(issue.tags || []).length}
                  </span>
                </div>

                <div className="ws-tag-list">
                  {(issue.tags || []).map((value) => (
                    <span key={value} className="ws-tag-chip">
                      <Tag size={11} className="ws-tag-icon" />
                      {value}
                      <button
                        type="button"
                        aria-label={`Remove ${value} tag`}
                        onClick={() =>
                          onUpdateIssue({
                            tags: issue.tags?.filter((item) => item !== value),
                          })
                        }
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {!(issue.tags || []).length && (
                    <span className="ws-no-tags-hint">No tags added yet</span>
                  )}
                </div>

                <form
                  className="ws-tag-input-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (tag.trim()) {
                      onUpdateIssue({
                        tags: [...new Set([...(issue.tags || []), tag.trim()])],
                      });
                      setTag("");
                    }
                  }}
                >
                  <input
                    aria-label="New tag"
                    placeholder="Add a tag..."
                    value={tag}
                    onChange={(event) => setTag(event.target.value)}
                  />
                  <button
                    className="ws-btn-add-tag"
                    type="submit"
                    disabled={!tag.trim()}
                  >
                    <Plus size={13} />
                    <span>Add</span>
                  </button>
                </form>
              </div>

              <div className="ws-notes-field-group">
                <label className="ws-field-label">
                  <span>Internal developer notes</span>
                  <small className="ws-field-desc">
                    Visible only to workspace members and collaborators
                  </small>
                  <textarea
                    className="ws-notes-textarea"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Implementation notes, reproduction steps, technical references or links..."
                  />
                </label>
              </div>

              <div className="ws-notes-actions">
                <button
                  type="button"
                  className="ws-btn-primary ws-save-notes-btn"
                  disabled={notes === (issue.devNotes || "")}
                  onClick={() => onUpdateIssue({ devNotes: notes })}
                >
                  <Check size={14} />
                  <span>Save notes</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}

export function ProjectIssuesTab({
  project,
  items,
  members = [],
  onError,
}: {
  project: Project;
  items: Issue[];
  members?: ProjectMember[];
  onError: (message: string) => void;
}) {
  const [params] = useSearchParams();
  const [view, setView] = useState("table");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [path, setPath] = useState(params.get("page") || "all");
  const [sort, setSort] = useState("newest");
  const [selectedId, setSelectedId] = useState<string | null>(
    params.get("issue"),
  );
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPath(params.get("page") || "all");
    setSelectedId(params.get("issue"));
  }, [params]);
  useEffect(() => setPage(1), [search, status, priority, path, sort]);
  const selected = items.find((issue) => issue.id === selectedId) || null;
  const filtered = items
    .filter(
      (issue) =>
        `${issue.title} ${issue.code} ${issue.author} ${issue.pagePath} ${issue.description || ""} ${(issue.tags || []).join(" ")}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (status === "all" ||
          issue.status === status ||
          (status === "new" && issue.status === "reopened")) &&
        (priority === "all" || issue.priority === priority) &&
        (path === "all" || issue.pagePath === path),
    )
    .sort((a, b) =>
      sort === "oldest"
        ? a.createdAtTimestamp - b.createdAtTimestamp
        : b.createdAtTimestamp - a.createdAtTimestamp,
    );
  function save(action: () => void | Promise<any>) {
    try {
      const res = action();
      if (res instanceof Promise) {
        res.catch((err: any) =>
          onError(err?.message || "Could not save this change. Please try again.")
        );
      }
      onError("");
    } catch (err: any) {
      onError(err?.message || "Could not save this change. Please try again.");
    }
  }
  return (
    <div className={`ws-feedback-workspace ${selected ? "has-inspector" : ""}`}>
      <div className="ws-feedback-main">
        <div className="ws-feedback-toolbar">
          <div className="ws-segment-control">
            <button
              aria-pressed={view === "table"}
              className={view === "table" ? "is-active" : ""}
              onClick={() => setView("table")}
            >
              <List size={16} />
              List View
            </button>
            <button
              aria-pressed={view === "board"}
              className={view === "board" ? "is-active" : ""}
              onClick={() => setView("board")}
            >
              <Grid size={16} />
              Board View
            </button>
          </div>
          <select
            aria-label="Filter pages"
            value={path}
            onChange={(event) => setPath(event.target.value)}
          >
            <option value="all">All Pages</option>
            {[...new Set(items.map((issue) => issue.pagePath))].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="all">All Statuses</option>
            {ISSUE_STATES.map((value) => (
              <option value={value} key={value}>
                {statusLabels[value]}
              </option>
            ))}
          </select>
          <SearchField
            placeholder="Search feedback or issues..."
            value={search}
            onChange={setSearch}
          />
          <ActionMenu
            label="More filters and sorting"
            trigger={<MoreHorizontal size={18} />}
          >
            <ActionItem onSelect={() => setPriority("all")}>
              All priorities {priority === "all" && "✓"}
            </ActionItem>
            {["high", "medium", "low"].map((value) => (
              <ActionItem key={value} onSelect={() => setPriority(value)}>
                {value} priority {priority === value && "✓"}
              </ActionItem>
            ))}
            <ActionItem
              onSelect={() => setSort(sort === "newest" ? "oldest" : "newest")}
            >
              Sort: {sort === "newest" ? "Oldest first" : "Newest first"}
            </ActionItem>
          </ActionMenu>
          {project.token && (
            <Link
              to={`/r/${project.token}`}
              className="ws-btn-primary"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12.5,
                height: 34,
                padding: "0 12px",
                whiteSpace: "nowrap",
                marginLeft: "auto",
                flexShrink: 0,
              }}
            >
              <Plus size={14} /> Add Feedback
            </Link>
          )}
        </div>
        {priority !== "all" && (
          <button
            className="ws-filter-reset"
            onClick={() => setPriority("all")}
          >
            {priority} priority <X size={12} />
          </button>
        )}
        {view === "table" ? (
          <IssuesFullTable
            issues={filtered}
            onSelectIssue={(issue) => setSelectedId(issue.id)}
            currentPage={page}
            pageSize={10}
            onPageChange={setPage}
          />
        ) : (
          <div className="ws-reference-board">
            {ISSUE_STATES.map((column) => {
              const cards = filtered.filter(
                (issue) =>
                  issue.status === column ||
                  (column === "new" && issue.status === "reopened"),
              );
              return (
                <section className="ws-board-column" key={column}>
                  <header>
                    <Badge value={column} />
                    <span className="ws-tab-counter">{cards.length}</span>
                  </header>
                  <div className="ws-board-cards">
                    {cards.map((issue) => (
                      <article className="ws-board-card" key={issue.id}>
                        <button
                          className="ws-board-card-open"
                          onClick={() => setSelectedId(issue.id)}
                        >
                          <span>{issue.title}</span>
                          <ChevronRight size={15} />
                        </button>
                        <button
                          className="ws-board-preview"
                          aria-label={`Inspect ${issue.title}`}
                          onClick={() => setSelectedId(issue.id)}
                        >
                          <ProjectThumbnail project={project} linked={false} />
                        </button>
                        <span className="ws-page-chip">{issue.pagePath}</span>
                        <footer>
                          <Avatar name={issue.assignee?.name || issue.author} />
                          <Badge value={issue.priority} />
                          <span>
                            <MessageSquare size={15} />
                            {issue.comments.length}
                          </span>
                        </footer>
                        <ActionMenu
                          label={`Move ${issue.code}`}
                          trigger={<MoreHorizontal size={16} />}
                        >
                          {ISSUE_STATES.filter((value) => value !== column).map(
                            (value) => (
                              <ActionItem
                                key={value}
                                onSelect={() =>
                                  save(() => setIssueStatus(issue.id, value))
                                }
                              >
                                Move to {statusLabels[value]}
                              </ActionItem>
                            ),
                          )}
                        </ActionMenu>
                      </article>
                    ))}
                    {!cards.length && (
                      <p className="ws-board-empty">
                        No {statusLabels[column].toLowerCase()} issues
                      </p>
                    )}
                  </div>
                  {project.token && (
                    <Link className="ws-board-add" to={`/r/${project.token}`}>
                      <Plus size={17} />
                      Add issue
                    </Link>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
      {selected && (
        <TaskDetailDrawer
          issue={selected}
          project={project}
          members={members}
          onClose={() => setSelectedId(null)}
          onStatusChange={(value) =>
            save(() => setIssueStatus(selected.id, value))
          }
          onUpdateIssue={(updates) =>
            save(() => updateIssue(selected.id, updates))
          }
          onAddComment={(comment) =>
            save(() => addIssueComment(selected.id, comment))
          }
        />
      )}
    </div>
  );
}
