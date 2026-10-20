import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUp,
  AtSign,
  ChevronRight,
  ExternalLink,
  Globe,
  Grid,
  List,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Smile,
  Trash2,
  X,
  Check,
  Tag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/menu";
import type { CommentAttachment, Issue, IssueStatus, UserRole } from "@/review/types";
import AttachmentPreview from "@/review/AttachmentPreview";
import {
  buildMentionUsers,
  detectActiveMention,
  applyMentionReplacement,
  renderRichTextWithMentions,
  type ActiveMentionQuery,
} from "@/review/mentions";
import {
  addIssueComment,
  deleteIssue,
  editIssueComment,
  deleteIssueComment,
  toggleIssueReaction,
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

const POPULAR_EMOJIS = ["👍", "❤️", "😂", "🎉", "🚀", "👀", "🔥", "👏"];
const EMPTY_ATTACHMENTS: CommentAttachment[] = [];

function ReactionChips({
  reactions = {},
  reactionActors,
  currentUserId,
  currentUserName,
  onToggleReaction,
  disabled,
}: {
  reactions?: Record<string, string[]>;
  reactionActors?: Record<string, Record<string, string>>;
  currentUserId?: string;
  currentUserName?: string;
  onToggleReaction: (emoji: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const entries = Object.entries(reactions).filter(([_, users]) => users && users.length > 0);

  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-2">
      {entries.map(([emoji, users]) => {
        const hasReacted =
          reactionActors?.[emoji] && currentUserId
            ? Boolean(reactionActors[emoji][currentUserId])
            : currentUserName
              ? users.includes(currentUserName)
              : false;
        const tooltip =
          users.length <= 3
            ? users.join(", ")
            : `${users.slice(0, 3).join(", ")} and ${users.length - 3} others`;

        return (
          <button
            key={emoji}
            type="button"
            disabled={disabled}
            title={tooltip}
            onClick={() => onToggleReaction(emoji)}
            className={cn(
              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-all cursor-pointer select-none",
              hasReacted
                ? "bg-blue-50/90 border-blue-300 text-[#087BFF] font-semibold shadow-[0_1px_2px_rgba(8,123,255,0.08)]"
                : "bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:border-zinc-300"
            )}
          >
            <span className="text-[13px] leading-none">{emoji}</span>
            <span className="text-[11px] leading-none">{users.length}</span>
          </button>
        );
      })}

      {!disabled && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center justify-center size-6 rounded-full border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 hover:border-zinc-300 text-zinc-500 hover:text-zinc-700 transition-colors cursor-pointer"
              title="Add reaction"
              aria-label="Add reaction"
            >
              <Smile size={13} />
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="start"
            collisionPadding={16}
            onOpenAutoFocus={(e) => e.preventDefault()}
            className="w-auto p-1 shadow-lg border-zinc-200/90 rounded-full flex items-center gap-0.5 bg-white/95 backdrop-blur-sm"
          >
            {POPULAR_EMOJIS.map((emoji) => {
              const isSelected =
                reactionActors?.[emoji] && currentUserId
                  ? Boolean(reactionActors[emoji][currentUserId])
                  : currentUserName
                    ? Boolean(reactions[emoji]?.includes(currentUserName))
                    : false;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onToggleReaction(emoji);
                    setOpen(false);
                  }}
                  className={cn(
                    "size-7 flex items-center justify-center rounded-full text-[15px] transition-all hover:scale-125 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
                    isSelected ? "bg-blue-50 ring-1 ring-blue-300" : "hover:bg-zinc-100"
                  )}
                >
                  {emoji}
                </button>
              );
            })}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

function InlineCommentEditor({
  text,
  attachments = EMPTY_ATTACHMENTS,
  label,
  onSave,
  onCancel,
}: {
  text: string;
  attachments?: CommentAttachment[];
  label: string;
  onSave: (text: string, attachments: CommentAttachment[]) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(text);
  const [images, setImages] = useState(attachments);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.setSelectionRange(text.length, text.length);
  }, []);

  useEscapeDismiss(true, onCancel, ESCAPE_PRIORITY.editor);

  return (
    <form
      className="feedback-inline-editor"
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving || (!value.trim() && !images.length)) return;
        setSaving(true);
        try {
          await onSave(value.trim(), images);
        } finally {
          setSaving(false);
        }
      }}
    >
      <textarea
        ref={input}
        aria-label={label}
        value={value}
        maxLength={4000}
        rows={3}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (!event.nativeEvent.isComposing && (event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      {!!images.length && (
        <div className="feedback-attachments">
          {images.map((image) => (
            <div key={image.id}>
              <img src={image.url} alt={image.name} />
              <button
                type="button"
                aria-label={`Remove image ${image.name}`}
                onClick={() => setImages((previous) => previous.filter((item) => item.id !== image.id))}
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      )}
      <footer>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || (!value.trim() && !images.length) || (value.trim() === text && images === attachments)}
        >
          Save changes
        </button>
      </footer>
    </form>
  );
}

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
  const [error, setError] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [picker, setPicker] = useState<"mention" | "emoji" | null>(null);
  const [activeMention, setActiveMention] = useState<ActiveMentionQuery | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [editing, setEditing] = useState<{ kind: "issue" | "reply"; id: string } | null>(null);
  const [preview, setPreview] = useState<CommentAttachment | null>(null);
  const [notes, setNotes] = useState("");
  const [tag, setTag] = useState("");
  const [tab, setTab] = useState("comments");
  const closeRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replyInputRef = useRef<HTMLTextAreaElement>(null);
  const restoreReplyFocus = useRef(false);

  const mentionUsers = useMemo(
    () =>
      buildMentionUsers({
        members,
        issues: issue ? [issue] : [],
      }),
    [members, issue]
  );

  const mentionNames = useMemo(() => mentionUsers.map((u) => u.name), [mentionUsers]);

  const filteredMentions = useMemo(() => {
    if (!activeMention) return mentionUsers;
    const q = activeMention.query.toLowerCase();
    return mentionUsers.filter((u) => u.name.toLowerCase().includes(q));
  }, [mentionUsers, activeMention]);

  useEscapeDismiss(!!issue && !preview && !editing, onClose, ESCAPE_PRIORITY.modal);
  useEffect(() => {
    setReply("");
    setAttachments([]);
    setError("");
    setPicker(null);
    setActiveMention(null);
    setEditing(null);
    setPreview(null);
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

  function onPickerCloseAutoFocus(event: Event) {
    event.preventDefault();
    if (restoreReplyFocus.current) {
      restoreReplyFocus.current = false;
      replyInputRef.current?.focus({ preventScroll: true });
    }
  }

  function insertText(text: string) {
    const start = replyInputRef.current?.selectionStart ?? reply.length;
    const end = replyInputRef.current?.selectionEnd ?? start;
    setReply((previous) => previous.slice(0, start) + text + previous.slice(end));
    setPicker(null);
    setActiveMention(null);
    requestAnimationFrame(() => {
      replyInputRef.current?.focus();
      replyInputRef.current?.setSelectionRange(start + text.length, start + text.length);
    });
  }

  function selectMentionUser(name: string) {
    if (activeMention) {
      const { nextText, nextCaret } = applyMentionReplacement(reply, activeMention, name);
      setReply(nextText);
      setActiveMention(null);
      setPicker(null);
      requestAnimationFrame(() => {
        replyInputRef.current?.focus();
        replyInputRef.current?.setSelectionRange(nextCaret, nextCaret);
      });
    } else {
      insertText(`@${name} `);
    }
  }

  async function handleFileUpload(files: File[]) {
    if (!issue || !files.length || uploading) return;
    if (files.length + attachments.length > 5) {
      setError("Maximum 5 images per reply.");
      return;
    }
    const invalid = files.find(
      (file) =>
        !["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "image/svg+xml"].includes(
          file.type.toLowerCase()
        ) || file.size > 10 * 1024 * 1024
    );
    if (invalid) {
      setError("Choose PNG, JPG, WebP, GIF, or SVG, max 10 MB per image.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const uploaded = await Promise.all(
        files.map(async (file) => {
          const res = await uploadImage(file, {
            bucket: "attachments",
            projectId: issue.projectId,
            issueId: issue.id,
          });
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
      setError(err?.message || "Could not upload image. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  async function handleAttachFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    await handleFileUpload(files);
  }

  async function handlePaste(event: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(event.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file));

    if (imageFiles.length > 0) {
      event.preventDefault();
      await handleFileUpload(imageFiles);
    }
  }

  function submitReply() {
    if (uploading || (!reply.trim() && !attachments.length)) return;
    onAddComment({
      author: authorName,
      authorRole: userRole,
      body: reply.trim(),
      attachments: attachments.length ? attachments : undefined,
    });
    setReply("");
    setAttachments([]);
    setError("");
    setPicker(null);
    setActiveMention(null);
    requestAnimationFrame(() => replyInputRef.current?.focus());
  }

  if (!issue) return null;
  const portal = project.token
    ? `/r/${project.token}?issueId=${encodeURIComponent(issue.id)}`
    : `/review?issueId=${encodeURIComponent(issue.id)}`;
  const canEditIssue = canManageProject(userRole) || issue.author === authorName;
  return (
    <aside
      className="ws-task-drawer ws-inspector"
      aria-label={`Task inspector: ${issue.title}`}
    >
      <header className="ws-inspector-header">
        <span>{issue.code}</span>
        <div>
          {canEditIssue && (
            <button
              type="button"
              className="ws-icon-button"
              aria-label="Edit issue title"
              title="Edit issue title"
              onClick={() => setEditing({ kind: "issue", id: issue.id })}
            >
              <Pencil size={14} />
            </button>
          )}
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
        {editing?.kind === "issue" && editing.id === issue.id ? (
          <InlineCommentEditor
            key={`issue-${issue.id}`}
            label="Edit issue title"
            text={issue.title}
            onCancel={() => setEditing(null)}
            onSave={async (text) => {
              await onUpdateIssue({ title: text });
              setEditing(null);
            }}
          />
        ) : (
          <h2>{renderRichTextWithMentions(issue.title, mentionNames)}</h2>
        )}
        <Link className="ws-inspector-path" to={portal}>
          <Globe size={13} />
          {issue.pagePath}
          <ExternalLink size={12} />
        </Link>
        <div className="ws-inspector-reporter">
          <Avatar name={issue.author} />
          <span>
            Reported {issue.createdAt}
            {issue.editedAt ? " · Edited" : ""} by <strong>{issue.author}</strong>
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
          <p className="ws-inspector-description">{renderRichTextWithMentions(issue.description, mentionNames)}</p>
        )}
        <div className="mb-3">
          <ReactionChips
            reactions={issue.reactions}
            reactionActors={issue.reactionActors}
            currentUserId={user?.id}
            currentUserName={authorName}
            onToggleReaction={(emoji) =>
              void toggleIssueReaction(issue.id, undefined, emoji, authorName, user?.id)
            }
          />
        </div>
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
            <div className="feedback-reply-count">
              <span>{issue.comments.length} {issue.comments.length === 1 ? "reply" : "replies"}</span>
              <i />
            </div>
            {!issue.comments.length && (
              <p className="feedback-no-replies">No replies yet. Be the first to leave a response below.</p>
            )}
            {issue.comments.map((comment, commentIndex) => {
              const canManageComment =
                userRole === "owner" || userRole === "admin" || comment.author === authorName;
              return (
                <article className="feedback-reply" key={comment.id}>
                  <Avatar name={comment.author} />
                  <div className="feedback-reply-content">
                    <div className="feedback-byline">
                      <strong>{comment.author}</strong>
                      <time>
                        {comment.createdAt}
                        {comment.editedAt ? " · Edited" : ""}
                      </time>
                      {canManageComment && (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            className="panel-icon-button reply-menu"
                            aria-label={`Options for reply ${commentIndex + 1}`}
                          >
                            <MoreHorizontal size={15} />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => setEditing({ kind: "reply", id: comment.id })}
                            >
                              <Pencil size={14} />
                              Edit reply
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-rose-600 focus:text-rose-700"
                              onSelect={() => void deleteIssueComment(issue.id, comment.id)}
                            >
                              <Trash2 size={14} />
                              Delete reply
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                    {editing?.kind === "reply" && editing.id === comment.id ? (
                      <InlineCommentEditor
                        key={comment.id}
                        label="Edit reply"
                        text={comment.body}
                        attachments={comment.attachments}
                        onCancel={() => setEditing(null)}
                        onSave={async (text, nextAttachments) => {
                          if (await editIssueComment(issue.id, comment.id, { body: text, attachments: nextAttachments })) {
                            setEditing(null);
                          }
                        }}
                      />
                    ) : (
                      <>
                        {comment.body && <p>{renderRichTextWithMentions(comment.body, mentionNames)}</p>}
                        {comment.attachments?.map((attachment) => (
                          <button
                            type="button"
                            key={attachment.id}
                            className="reply-attachment"
                            aria-label={`View image ${attachment.name}`}
                            onClick={() => setPreview(attachment)}
                          >
                            <img src={attachment.url} alt={attachment.name} />
                            <span>{attachment.name}</span>
                          </button>
                        ))}
                        <ReactionChips
                          reactions={comment.reactions}
                          reactionActors={comment.reactionActors}
                          currentUserId={user?.id}
                          currentUserName={authorName}
                          onToggleReaction={(emoji) =>
                            void toggleIssueReaction(issue.id, comment.id, emoji, authorName, user?.id)
                          }
                        />
                      </>
                    )}
                  </div>
                </article>
              );
            })}
            <form
              className={cn("feedback-composer ws-feedback-composer relative", isDragOver && "feedback-composer-dragover")}
              onDragOver={(event) => {
                if (event.dataTransfer.types.includes("Files")) {
                  event.preventDefault();
                  setIsDragOver(true);
                }
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={async (event) => {
                event.preventDefault();
                setIsDragOver(false);
                const files = Array.from(event.dataTransfer.files).filter((file) =>
                  file.type.startsWith("image/")
                );
                if (files.length > 0) {
                  await handleFileUpload(files);
                }
              }}
              onSubmit={(event) => {
                event.preventDefault();
                submitReply();
              }}
            >
              {activeMention && filteredMentions.length > 0 && (
                <div
                  className="absolute bottom-full left-3 right-3 z-50 mb-1.5 max-h-44 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)]"
                  role="listbox"
                  aria-label="Mention suggestions"
                >
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Mention someone
                  </div>
                  {filteredMentions.map((person, idx) => (
                    <button
                      key={person.id}
                      type="button"
                      role="option"
                      aria-selected={idx === mentionIndex}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] font-medium transition-colors",
                        idx === mentionIndex
                          ? "bg-blue-50 text-[#087BFF]"
                          : "text-zinc-700 hover:bg-zinc-100"
                      )}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectMentionUser(person.name);
                      }}
                    >
                      <Avatar name={person.name} src={person.avatar} />
                      <span className="truncate flex-1 font-semibold">{person.name}</span>
                      {person.role && (
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
                          {person.role}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              <textarea
                ref={replyInputRef}
                aria-label="Reply to thread"
                placeholder="Write a reply… Type @ to mention (Ctrl+V to paste screenshot)"
                rows={2}
                maxLength={4000}
                value={reply}
                onPaste={handlePaste}
                onChange={(event) => {
                  const nextVal = event.target.value;
                  const caret = event.target.selectionStart ?? nextVal.length;
                  setReply(nextVal);
                  setActiveMention(detectActiveMention(nextVal, caret));
                  setMentionIndex(0);
                }}
                onClick={(event) => {
                  const caret = event.currentTarget.selectionStart ?? reply.length;
                  setActiveMention(detectActiveMention(reply, caret));
                }}
                onKeyDown={(event) => {
                  if (activeMention && filteredMentions.length > 0) {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      setMentionIndex((prev) => (prev + 1) % filteredMentions.length);
                      return;
                    }
                    if (event.key === "ArrowUp") {
                      event.preventDefault();
                      setMentionIndex((prev) => (prev - 1 + filteredMentions.length) % filteredMentions.length);
                      return;
                    }
                    if (event.key === "Enter" || event.key === "Tab") {
                      event.preventDefault();
                      const chosenPerson = filteredMentions[mentionIndex] ?? filteredMentions[0];
                      if (chosenPerson) {
                        selectMentionUser(chosenPerson.name);
                      }
                      return;
                    }
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setActiveMention(null);
                      return;
                    }
                  }
                  if (!event.nativeEvent.isComposing && (event.ctrlKey || event.metaKey) && event.key === "Enter") {
                    event.preventDefault();
                    event.stopPropagation();
                    submitReply();
                  }
                }}
              />
              {uploading && (
                <div className="feedback-upload-indicator">
                  <Loader2 size={13} className="animate-spin" />
                  <span>Uploading attachment...</span>
                </div>
              )}
              {!!attachments.length && (
                <div className="feedback-attachments">
                  {attachments.map((attachment) => (
                    <div key={attachment.id}>
                      <img src={attachment.url} alt={attachment.name} />
                      <button
                        type="button"
                        aria-label={`Remove image ${attachment.name}`}
                        onClick={() =>
                          setAttachments((prev) => prev.filter((item) => item.id !== attachment.id))
                        }
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {error && (
                <p className="feedback-error" role="alert">
                  {error}
                </p>
              )}
              <div className="feedback-composer-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/svg+xml"
                  multiple
                  hidden
                  onChange={handleAttachFiles}
                />
                <button
                  type="button"
                  className="composer-action"
                  disabled={uploading}
                  aria-label="Attach images"
                  title="Attach images"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip size={15} />
                </button>
                <Popover
                  open={picker === "mention"}
                  onOpenChange={(open) => setPicker(open ? "mention" : null)}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="composer-action"
                      aria-label="Mention teammate"
                      title="Mention teammate"
                    >
                      <AtSign size={15} />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="top"
                    align="start"
                    className="w-52 p-1 max-h-56 overflow-y-auto bg-white"
                    onEscapeKeyDown={() => {
                      restoreReplyFocus.current = true;
                    }}
                    onCloseAutoFocus={onPickerCloseAutoFocus}
                  >
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Mention someone
                    </div>
                    {mentionUsers.map((person) => (
                      <button
                        type="button"
                        className="mention-option w-full justify-between"
                        key={person.id}
                        onClick={() => selectMentionUser(person.name)}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Avatar name={person.name} src={person.avatar} />
                          <span className="truncate">{person.name}</span>
                        </span>
                        {person.role && (
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 shrink-0">
                            {person.role}
                          </span>
                        )}
                      </button>
                    ))}
                  </PopoverContent>
                </Popover>
                <Popover
                  open={picker === "emoji"}
                  onOpenChange={(open) => setPicker(open ? "emoji" : null)}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="composer-action"
                      aria-label="Insert emoji"
                      title="Insert emoji"
                    >
                      <Smile size={15} />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="top"
                    align="start"
                    className="flex p-1 bg-white"
                    onEscapeKeyDown={() => {
                      restoreReplyFocus.current = true;
                    }}
                    onCloseAutoFocus={onPickerCloseAutoFocus}
                  >
                    {["👍", "❤️", "😊", "🎉", "✅"].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="p-2 rounded hover:bg-zinc-100"
                        onClick={() => insertText(emoji)}
                        aria-label={`Insert ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </PopoverContent>
                </Popover>
                <span className="feedback-send-hint" role="status">
                  {uploading ? "Loading images…" : "Ctrl/⌘ + Enter"}
                </span>
                <button
                  type="submit"
                  className="feedback-send"
                  aria-label="Send reply"
                  disabled={uploading || (!reply.trim() && !attachments.length)}
                >
                  <ArrowUp size={16} />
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
      {preview && <AttachmentPreview attachment={preview} onClose={() => setPreview(null)} />}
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
