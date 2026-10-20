import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { ArrowLeft, ArrowUp, AtSign, Check, CheckCheck, ChevronLeft, ChevronRight, Code2, Copy, Crop, Crosshair, Loader2, LocateFixed, MapPin, MessageSquare, MoreHorizontal, Paperclip, Pencil, Plus, RotateCcw, Search, Smile, Sparkles, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { PARTICIPANTS } from "./mockData";
import { ISSUE_STATUS_LABEL, type Comment, type CommentAttachment, type ElementContext, type Issue, type IssueStatus, type Participant, type TextEdit } from "./types";
import { findFeedback, type FeedbackFilter, type IssuePatch, type ReplyPatch } from "./feedback";
import { buildBatchAiPrompt, buildIssueAiPrompt } from "./aiPrompt";
import {
  applyMentionReplacement,
  buildMentionUsers,
  detectActiveMention,
  renderRichTextWithMentions,
  type ActiveMentionQuery,
} from "./mentions";
import IssueActions from "./IssueActions";
import AttachmentPreview from "./AttachmentPreview";
import { uploadImage } from "@/lib/upload";

type Draft = { text: string; attachments: CommentAttachment[] };
type Editing = { kind: "issue" | "reply"; id: string } | null;
const EMPTY_DRAFT: Draft = { text: "", attachments: [] };
const EMPTY_ATTACHMENTS: CommentAttachment[] = [];

const POPULAR_EMOJIS = ["👍", "❤️", "😂", "🎉", "🚀", "👀", "🔥", "👏"];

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
        const hasReacted = reactionActors?.[emoji] && currentUserId
          ? Boolean(reactionActors[emoji][currentUserId]) : currentUserName ? users.includes(currentUserName) : false;
        const tooltip = users.length <= 3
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
              const isSelected = reactionActors?.[emoji] && currentUserId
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

function Avatar({ name }: { name: string }) {
  const person = PARTICIPANTS.find((participant) => participant.name === name);
  const [failed, setFailed] = useState(false);
  return person?.avatar && !failed ? (
    <img className="feedback-avatar" src={person.avatar} alt={name} onError={() => setFailed(true)} />
  ) : (
    <span className="feedback-avatar avatar-fallback" aria-label={name}>
      {name.slice(0, 1)}
    </span>
  );
}

function pageName(path: string) {
  return path === "/" ? "Home" : path === "/products" ? "Products" : path === "/about" ? "About" : "Details";
}

function getIssueElementContext(issue: Issue): ElementContext | undefined {
  return issue.elementContext || issue.clientDeviceInfo?.elementContext;
}

function ElementContextCard({
  ctx,
  selectorFallback,
  onCopySelector,
  onCopyAiPrompt,
  onLocate,
}: {
  ctx?: ElementContext;
  selectorFallback?: string;
  onCopySelector: (selector: string) => void;
  onCopyAiPrompt: () => void;
  onLocate: () => void;
}) {
  const [showCode, setShowCode] = useState(false);
  const selector = ctx?.selector || selectorFallback || "";
  if (!ctx && !selector) return null;

  return (
    <div className="my-2.5 rounded-xl border border-blue-200/80 bg-gradient-to-b from-blue-50/60 to-white p-2.5 text-xs shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onLocate}
          title="Locate and highlight element on preview"
          className="inline-flex items-center gap-1.5 min-w-0 font-semibold text-[#0055F4] hover:underline cursor-pointer"
        >
          <Crosshair size={13} className="shrink-0 text-[#087BFF]" />
          {ctx?.tagName && (
            <code className="rounded bg-blue-100/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0055F4]">
              &lt;{ctx.tagName}&gt;
            </code>
          )}
          <span className="truncate">{ctx?.label || "Selected DOM Element"}</span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {ctx?.dynamicParentLabel && (
            <span
              className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
              title={`Dynamic element inside "${ctx.dynamicParentLabel}"`}
            >
              in {ctx.dynamicParentLabel}
            </span>
          )}
          {(ctx?.htmlSnippet || selector) && (
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              title="Toggle DOM selector & HTML snippet"
              aria-expanded={showCode}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer",
                showCode
                  ? "border-blue-300 bg-blue-100/80 text-[#0055F4]"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
              )}
            >
              <Code2 size={11} />
              <span>DOM</span>
            </button>
          )}
        </div>
      </div>

      {ctx?.breadcrumb && (
        <div
          className="mt-1.5 truncate font-mono text-[10px] text-zinc-500"
          title={ctx.breadcrumb}
        >
          {ctx.breadcrumb}
        </div>
      )}

      {ctx?.computedStyles && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] text-zinc-600">
          {ctx.computedStyles.dimensions && (
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono">
              {ctx.computedStyles.dimensions}
            </span>
          )}
          {ctx.computedStyles.fontSize && (
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono">
              {ctx.computedStyles.fontSize}
            </span>
          )}
          {ctx.computedStyles.color && (
            <span className="inline-flex items-center gap-1 rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono">
              <span
                className="size-2 rounded-full border border-zinc-300"
                style={{ backgroundColor: ctx.computedStyles.color }}
              />
              {ctx.computedStyles.color}
            </span>
          )}
          {ctx.attributes?.href && (
            <span
              className="max-w-[160px] truncate rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-zinc-500"
              title={`href="${ctx.attributes.href}"`}
            >
              href={ctx.attributes.href}
            </span>
          )}
        </div>
      )}

      {showCode && (
        <div className="mt-2 space-y-1.5 border-t border-blue-100 pt-2">
          {selector && (
            <div className="flex items-center justify-between gap-1.5 rounded-lg border border-zinc-200 bg-zinc-900 px-2 py-1 text-[10px] font-mono text-zinc-100">
              <span className="truncate" title={selector}>
                {selector}
              </span>
              <button
                type="button"
                onClick={() => onCopySelector(selector)}
                title="Copy CSS selector"
                className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-200 hover:bg-zinc-700 cursor-pointer inline-flex items-center gap-1"
              >
                <Copy size={10} />
                Copy
              </button>
            </div>
          )}
          {ctx?.htmlSnippet && (
            <pre className="max-h-24 overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[10px] leading-relaxed text-zinc-700">
              {ctx.htmlSnippet}
            </pre>
          )}
        </div>
      )}

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-blue-100/80 pt-2">
        <span className="text-[10px] text-zinc-500">
          Ready for Cursor / Claude / AI Agent
        </span>
        <button
          type="button"
          onClick={onCopyAiPrompt}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#087BFF] hover:bg-[#0055F4] px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition-colors cursor-pointer"
        >
          <Sparkles size={12} />
          Copy AI Prompt
        </button>
      </div>
    </div>
  );
}

const FeedbackPanel = memo(function FeedbackPanel({
  draftScope,
  onOpenSource,
  onRelocate,
  issues,
  selectedIssueId,
  hoveredIssueId,
  onHoverIssue,
  onSelectIssue,
  onReply,
  onStatusChange,
  onDeleteIssue,
  onDeleteIssues,
  onUpdateIssues,
  onChangeReply,
  onToggleReaction,
  onNotify,
  readOnly,
  visible,
  completionRevision,
  editRequest,
  onCreate,
  onSelectElementTool,
  onClose,
  currentUserName,
  currentUserId,
  userRole = "reviewer",
  participants,
  projectName,
  websiteUrl,
  textEdits,
}: {
  draftScope: string;
  onOpenSource?: (issueId: string) => void;
  onRelocate?: (issueId: string) => void;
  currentUserName?: string;
  currentUserId?: string;
  userRole?: "owner" | "admin" | "reviewer" | "client" | "approver" | "guest";
  participants?: Participant[];
  projectName?: string;
  websiteUrl?: string;
  textEdits?: TextEdit[];
  issues: Issue[];
  selectedIssueId: string | null;
  hoveredIssueId?: string | null;
  onHoverIssue?: (id: string | null) => void;
  onSelectIssue: (id: string | null) => void;
  onReply: (issueId: string, comment: Comment) => Promise<boolean> | boolean;
  onStatusChange: (issueId: string, status: IssueStatus) => void;
  onDeleteIssue?: (issueId: string) => void;
  onDeleteIssues: (ids: string[]) => void;
  onUpdateIssues: (ids: string[], patch: IssuePatch, expected?: IssuePatch) => Promise<boolean> | boolean;
  onChangeReply: (issueId: string, replyId: string, patch: ReplyPatch | null, expected?: ReplyPatch) => Promise<boolean> | boolean;
  onToggleReaction?: (issueId: string, replyId: string | undefined, emoji: string) => void;
  onNotify: (message: string, error?: boolean) => void;
  readOnly: boolean;
  visible: boolean;
  completionRevision: number;
  editRequest?: { id: string; at: number } | null;
  onCreate: () => void;
  onSelectElementTool?: () => void;
  onClose?: () => void;
}) {
  const [filter, setFilter] = useState<FeedbackFilter>("open");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<Editing>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    try { return JSON.parse(sessionStorage.getItem(`proofly-reply-drafts:${draftScope}`) || "{}"); } catch { return {}; }
  });
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { sessionStorage.setItem(`proofly-reply-drafts:${draftScope}`, JSON.stringify(drafts)); } catch { /* In-memory drafts remain available. */ }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftScope, drafts]);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [picker, setPicker] = useState<"mention" | "emoji" | null>(null);
  const [activeMention, setActiveMention] = useState<ActiveMentionQuery | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [preview, setPreview] = useState<CommentAttachment | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const replyInput = useRef<HTMLTextAreaElement>(null);
  const restoreReplyFocus = useRef(false);
  const thread = useRef<HTMLDivElement>(null);
  const previousThread = useRef<{ id?: string; count: number }>({ count: 0 });
  const lastSent = useRef<Draft | null>(null);
  const mentionUsers = useMemo(
    () => buildMentionUsers({ participants, issues }),
    [participants, issues]
  );
  const mentionNames = useMemo(() => mentionUsers.map((u) => u.name), [mentionUsers]);
  const filteredMentions = useMemo(() => {
    const q = activeMention?.query.trim().toLowerCase() || "";
    if (!q) return mentionUsers;
    return mentionUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.role && u.role.toLowerCase().includes(q))
    );
  }, [mentionUsers, activeMention]);
  const resolved = useMemo(() => issues.filter((issue) => issue.status === "done").length, [issues]);
  const filtered = useMemo(() => findFeedback(issues, filter, query, sort), [issues, filter, query, sort]);
  const active = issues.find((issue) => issue.id === selectedIssueId);
  const draft = active ? drafts[active.id] ?? EMPTY_DRAFT : EMPTY_DRAFT;
  const chosen = selected.filter((id) => filtered.some((issue) => issue.id === id));
  const index = active ? filtered.findIndex((issue) => issue.id === active.id) : -1;

  useEffect(() => {
    setError("");
    setPicker(null);
    setEditing((previous) => (previous?.kind === "issue" && previous.id === selectedIssueId ? previous : null));
    setSelected([]);
    setSelecting(false);
    setActiveMention(null);
  }, [selectedIssueId]);

  useEffect(() => {
    setSelected([]);
  }, [filter, query]);

  useLayoutEffect(() => {
    setFilter("open");
  }, [completionRevision]);

  useEffect(() => {
    if (active && !filtered.some((issue) => issue.id === active.id)) {
      setFilter(active.status === "done" ? "resolved" : "open");
      setQuery("");
    }
  }, [active?.id, active?.status]);

  useEffect(() => {
    if (editRequest && issues.some((issue) => issue.id === editRequest.id) && !readOnly) {
      setEditing({ kind: "issue", id: editRequest.id });
    }
  }, [editRequest, readOnly]);

  useEffect(() => {
    if (thread.current) {
      if (previousThread.current.id !== active?.id) thread.current.scrollTop = 0;
      else if ((active?.comments.length ?? 0) > previousThread.current.count) {
        thread.current.scrollTop = thread.current.scrollHeight;
      }
    }
    previousThread.current = { id: active?.id, count: active?.comments.length ?? 0 };
  }, [active?.id, active?.comments.length]);

  useEscapeDismiss(visible && selecting, () => {
    setSelecting(false);
    setSelected([]);
  }, ESCAPE_PRIORITY.panelSelection);

  function updateDraft(id: string, update: (previous: Draft) => Draft) {
    setDrafts((previous) => ({ ...previous, [id]: update(previous[id] ?? EMPTY_DRAFT) }));
  }

  function editIssue(issue: Issue) {
    onSelectIssue(issue.id);
    setEditing({ kind: "issue", id: issue.id });
  }

  async function copyIssue(issue: Issue) {
    try {
      await navigator.clipboard.writeText(`${issue.code} · ${pageName(issue.pagePath)}\n${issue.title}`);
      onNotify("Copied feedback to clipboard");
    } catch {
      onNotify("Could not copy. Please try again.", true);
    }
  }

  async function copyAiPrompt(issue: Issue) {
    try {
      const prompt = buildIssueAiPrompt(issue, { projectName, websiteUrl, textEdits });
      await navigator.clipboard.writeText(prompt);
      const elLabel = getIssueElementContext(issue)?.label;
      onNotify(
        elLabel
          ? `Copied AI Prompt for ${issue.code} (${elLabel})`
          : `Copied AI Prompt for ${issue.code} to clipboard`
      );
    } catch {
      onNotify("Could not copy AI prompt. Please try again.", true);
    }
  }

  async function copyBatchAiPrompt(ids: string[]) {
    const selectedIssues = issues.filter((item) => ids.includes(item.id));
    if (!selectedIssues.length) return;
    try {
      const prompt = buildBatchAiPrompt(selectedIssues, { projectName, websiteUrl, textEdits });
      await navigator.clipboard.writeText(prompt);
      onNotify(`Copied AI Prompt for ${selectedIssues.length} feedback item${selectedIssues.length > 1 ? "s" : ""}`);
    } catch {
      onNotify("Could not copy AI prompt. Please try again.", true);
    }
  }

  async function copySelectorText(selector: string) {
    try {
      await navigator.clipboard.writeText(selector);
      onNotify("Copied CSS selector to clipboard");
    } catch {
      onNotify("Could not copy selector.", true);
    }
  }

  function onPickerCloseAutoFocus(event: Event) {
    event.preventDefault();
    if (restoreReplyFocus.current) {
      restoreReplyFocus.current = false;
      replyInput.current?.focus({ preventScroll: true });
    }
  }

  function insertText(text: string) {
    if (!active || readOnly) return;
    const start = replyInput.current?.selectionStart ?? draft.text.length;
    const end = replyInput.current?.selectionEnd ?? start;
    updateDraft(active.id, (previous) => ({
      ...previous,
      text: previous.text.slice(0, start) + text + previous.text.slice(end),
    }));
    setPicker(null);
    setActiveMention(null);
    requestAnimationFrame(() => {
      replyInput.current?.focus();
      replyInput.current?.setSelectionRange(start + text.length, start + text.length);
    });
  }

  function selectMentionUser(name: string) {
    if (!active || readOnly) return;
    if (activeMention) {
      const { nextText, nextCaret } = applyMentionReplacement(draft.text, activeMention, name);
      updateDraft(active.id, (previous) => ({ ...previous, text: nextText }));
      setActiveMention(null);
      setPicker(null);
      requestAnimationFrame(() => {
        replyInput.current?.focus();
        replyInput.current?.setSelectionRange(nextCaret, nextCaret);
      });
    } else {
      insertText(`@${name} `);
    }
  }

  async function handleFileUpload(files: File[]) {
    if (!active || readOnly || !files.length || uploading) return;
    const id = active.id;
    if (files.length + draft.attachments.length > 5) {
      setError("Maximum 5 images per reply.");
      return;
    }
    const invalidFile = files.find(
      (file) =>
        !["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "image/svg+xml"].includes(file.type.toLowerCase()) ||
        file.size > 10 * 1024 * 1024
    );
    if (invalidFile) {
      setError("Choose PNG, JPG, WebP, GIF, or SVG, max 10 MB per image.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const attachments = await Promise.all(
        files.map(async (file) => {
          const res = await uploadImage(file, {
            bucket: "attachments",
            projectId: active.projectId,
            issueId: active.id,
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
      updateDraft(id, (previous) => ({
        ...previous,
        attachments: [...previous.attachments, ...attachments],
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload image. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  async function attachFiles(event: ChangeEvent<HTMLInputElement>) {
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

  async function sendReply() {
    if (!active || readOnly || uploading || isSubmittingReply || (!draft.text.trim() && !draft.attachments.length))
      return;
    const issueId = active.id;
    const snapshotDraft = draft;
    lastSent.current = snapshotDraft;
    updateDraft(issueId, () => EMPTY_DRAFT);
    setError("");
    setPicker(null);
    setActiveMention(null);
    requestAnimationFrame(() => replyInput.current?.focus());
    setIsSubmittingReply(true);
    try {
      const ok = await onReply(issueId, {
        id: crypto.randomUUID(),
        author: currentUserName || "Reviewer",
        authorRole: (userRole as any) || "reviewer",
        body: snapshotDraft.text.trim(),
        createdAt: "Just now",
        attachments: snapshotDraft.attachments,
      });
      if (!ok) {
        updateDraft(issueId, (current) => (current.text || current.attachments.length ? current : snapshotDraft));
      }
    } finally {
      setIsSubmittingReply(false);
    }
  }

  function locate() {
    if (!active) return;
    onSelectIssue(active.id);
  }

  function menu(issue: Issue) {
    const canDelete = !readOnly && (userRole === "owner" || userRole === "admin" || (userRole === "reviewer" && issue.author === currentUserName));
    const canResolve = !readOnly && userRole !== "client";
    const canEdit = !readOnly && (userRole === "owner" || userRole === "admin" || issue.author === currentUserName);

    return (
      <IssueActions
        issue={issue}
        readOnly={readOnly}
        canEdit={canEdit}
        canResolve={canResolve}
        canDelete={canDelete}
        onEdit={() => editIssue(issue)}
        onResolve={() => onStatusChange(issue.id, issue.status === "done" ? "reopened" : "done")}
        onDelete={() => onDeleteIssue?.(issue.id)}
        onCopy={() => void copyIssue(issue)}
        onCopyAiPrompt={() => void copyAiPrompt(issue)}
      />
    );
  }

  return (
    <section
      className="review-panel feedback-panel"
      aria-label="Feedback"
      onKeyDown={(event) => {
        if (
          !visible ||
          !selecting ||
          event.nativeEvent.isComposing ||
          (event.target as HTMLElement).closest('input:not([type="checkbox"]),textarea,select')
        )
          return;
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
          event.preventDefault();
          event.stopPropagation();
          setSelected(filtered.map((issue) => issue.id));
        }
        if (!event.repeat && chosen.length && (event.key === "Delete" || event.key === "Backspace")) {
          event.preventDefault();
          event.stopPropagation();
          onDeleteIssues(chosen);
          setSelected([]);
        }
      }}
    >
      <header className="feedback-header">
        {active && (
          <button
            type="button"
            className="feedback-back panel-icon-button"
            aria-label="Back to feedback list"
            onClick={() => onSelectIssue(null)}
          >
            <ArrowLeft size={16} />
          </button>
        )}
        <h2>{active ? `Feedback ${active.code}` : "Feedback"}</h2>
        {!active && <span className="feedback-total">{filtered.length}</span>}
        {active?.status === "done" && (
          <span className="feedback-status-pill done">
            <Check size={11} />
            Resolved
          </span>
        )}
        {!active && !readOnly && (
          <div className="flex items-center gap-1">
            {onSelectElementTool && (
              <button
                type="button"
                className="feedback-create"
                title="Select any DOM element on the preview (E)"
                onClick={onSelectElementTool}
              >
                <Crosshair size={13} />
                Element
              </button>
            )}
            <button type="button" className="feedback-create" onClick={onCreate}>
              <Plus size={13} />
              Comment
            </button>
          </div>
        )}
        <button
          type="button"
          className="panel-icon-button ml-auto"
          aria-label="Close Feedback"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>

      {!active && (
        <>
          <div className="feedback-searchbar">
            <label>
              <Search size={14} />
              <input
                aria-label="Search feedback"
                placeholder="Search comments, #code, or author…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
                  <X size={13} />
                </button>
              )}
            </label>
            {!readOnly && (
              <button
                type="button"
                className={cn("feedback-select-mode", selecting && "is-active")}
                aria-pressed={selecting}
                onClick={() => {
                  setSelecting(!selecting);
                  setSelected([]);
                }}
              >
                {selecting ? "Cancel" : "Select"}
              </button>
            )}
          </div>
          <div className="feedback-filterbar">
            <div className="feedback-tabs" aria-label="Filter feedback">
              {(
                [
                  ["all", "All", issues.length],
                  ["open", "Open", issues.length - resolved],
                  ["resolved", "Resolved", resolved],
                ] as const
              ).map(([id, label, count]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  className={cn(filter === id && "is-active")}
                  onClick={() => setFilter(id)}
                >
                  {label}
                  <span>{count}</span>
                </button>
              ))}
            </div>
            <select
              aria-label="Sort feedback"
              value={sort}
              onChange={(event) => setSort(event.target.value as "newest" | "oldest")}
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
            </select>
          </div>
          {selecting && (
            <div className="feedback-bulk">
              <label>
                <input
                  type="checkbox"
                  aria-label="Select all visible feedback"
                  checked={filtered.length > 0 && chosen.length === filtered.length}
                  onChange={(event) =>
                    setSelected(event.target.checked ? filtered.map((issue) => issue.id) : [])
                  }
                />
                {chosen.length ? `${chosen.length} selected` : "Select feedback"}
              </label>
              <div>
                <button
                  type="button"
                  title="Copy AI Prompt for selected feedback"
                  aria-label="Copy AI Prompt for selected feedback"
                  disabled={!chosen.length}
                  onClick={() => {
                    void copyBatchAiPrompt(chosen);
                  }}
                >
                  <Sparkles size={15} className="text-[#087BFF]" />
                </button>
                <button
                  type="button"
                  title="Resolve selected feedback"
                  aria-label="Resolve selected feedback"
                  disabled={!chosen.length}
                  onClick={() => {
                    onUpdateIssues(chosen, { status: "done" });
                    setSelected([]);
                  }}
                >
                  <CheckCheck size={15} />
                </button>
                <button
                  type="button"
                  title="Reopen selected feedback"
                  aria-label="Reopen selected feedback"
                  disabled={!chosen.length}
                  onClick={() => {
                    onUpdateIssues(chosen, { status: "reopened" });
                    setSelected([]);
                  }}
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  className="is-danger"
                  title="Delete selected feedback · Can be undone"
                  aria-label="Delete selected feedback"
                  disabled={!chosen.length}
                  onClick={() => {
                    onDeleteIssues(chosen);
                    setSelected([]);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <div className="feedback-body">
        {!active ? (
          <aside className="feedback-list" aria-label="Feedback list">
            {!filtered.length && (
              <div className="feedback-empty">
                <MessageSquare size={28} />
                <strong>
                  {query
                    ? "No feedback found"
                    : filter === "resolved"
                      ? "No resolved feedback yet"
                      : filter === "open"
                        ? "No open feedback remaining"
                        : "No feedback yet"}
                </strong>
                <p>
                  {query
                    ? "Try searching by #code, keyword, or author name."
                    : filter !== "all"
                      ? "Select 'All' to view other feedback."
                      : readOnly
                        ? "This version is read-only. Switch to the current milestone to add comments."
                        : "Click or drag on the page to drop your first comment."}
                </p>
                {query || filter !== "all" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                  >
                    Clear filters
                  </button>
                ) : (
                  !readOnly && (
                    <button type="button" onClick={onCreate}>
                      <Plus size={14} />
                      Create first comment
                    </button>
                  )
                )}
              </div>
            )}
            {filtered.map((issue) => (
              <article
                key={issue.id}
                className={cn(
                  "feedback-row",
                  hoveredIssueId === issue.id && "is-hovered",
                  chosen.includes(issue.id) && "is-checked"
                )}
                onMouseEnter={() => onHoverIssue?.(issue.id)}
                onMouseLeave={() => onHoverIssue?.(null)}
              >
                {selecting && (
                  <input
                    className="feedback-row-check"
                    type="checkbox"
                    aria-label={`Select feedback ${issue.code}`}
                    checked={chosen.includes(issue.id)}
                    onChange={(event) =>
                      setSelected((previous) =>
                        event.target.checked ? [...previous, issue.id] : previous.filter((id) => id !== issue.id)
                      )
                    }
                  />
                )}
                <button
                  type="button"
                  className="feedback-row-open"
                  aria-label={`View feedback ${issue.code}: ${issue.title}`}
                  onClick={() => onSelectIssue(issue.id)}
                >
                  <span className="feedback-row-main">
                    <Avatar name={issue.author} />
                    <span className="feedback-row-copy">
                      <span className="feedback-byline">
                        <strong>{issue.author}</strong>
                        <time>{issue.createdAt}</time>
                      </span>
                      <span className="feedback-row-title">{issue.title}</span>
                      {getIssueElementContext(issue) && (
                        <small className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded bg-blue-50/90 px-1.5 py-0.5 text-[10px] font-medium text-[#0055F4] border border-blue-200/70">
                          <Crosshair size={10} className="shrink-0" />
                          <span className="truncate">{getIssueElementContext(issue)!.label}</span>
                          {getIssueElementContext(issue)!.dynamicParentLabel && (
                            <span className="shrink-0 text-amber-700">· in {getIssueElementContext(issue)!.dynamicParentLabel}</span>
                          )}
                        </small>
                      )}
                      {issue.sourceIssueId && <small className="block text-amber-700">Carried forward · {!issue.anchor ? "needs a new pin" : "pin updated"}</small>}
                    </span>
                  </span>
                  <span className="feedback-row-meta">
                    {issue.status === "done" ? (
                      <Check size={12} className="text-emerald-500" />
                    ) : getIssueElementContext(issue) ? (
                      <Crosshair size={12} className="text-[#087BFF]" />
                    ) : issue.area ? (
                      <Crop size={12} />
                    ) : (
                      <MapPin size={12} />
                    )}
                    <b>{issue.code}</b>
                    <span className="feedback-page-badge">{pageName(issue.pagePath)}</span>
                    {issue.priority === "high" && <span className="feedback-priority-high">High</span>}
                    <em>{issue.comments.length}</em>
                  </span>
                </button>
                {menu(issue)}
              </article>
            ))}
          </aside>
        ) : (
          <div className="feedback-thread">
            <div className="feedback-location-context">
              <div className="feedback-viewing">
                <span className="feedback-viewing-dot" />
                <span>
                  {active.code} · {pageName(active.pagePath)}
                </span>
                <b>
                  {index + 1} / {filtered.length}
                </b>
              </div>
              <div className="feedback-location-actions">
                <button type="button" className="feedback-locate-btn" onClick={locate}>
                  <LocateFixed size={13} />
                  Locate on page
                </button>
                <nav aria-label="Navigate feedback">
                  <button
                    type="button"
                    aria-label="Previous comment"
                    disabled={index <= 0}
                    onClick={() => onSelectIssue(filtered[index - 1].id)}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next comment"
                    disabled={index < 0 || index >= filtered.length - 1}
                    onClick={() => onSelectIssue(filtered[index + 1].id)}
                  >
                    <ChevronRight size={14} />
                  </button>
                </nav>
              </div>
            </div>

            <div className="feedback-thread-scroll" ref={thread}>
              {active.sourceIssueId && <div className="version-confirm">Carried forward from an earlier version. {!active.anchor && "This feedback needs a new pin."} <button type="button" className="underline" onClick={() => onOpenSource?.(active.sourceIssueId!)}>Open original thread</button>{!readOnly && !active.anchor && <button type="button" className="underline ml-2" onClick={() => onRelocate?.(active.id)}>Place new pin</button>}</div>}
              <div className="feedback-thread-author">
                <Avatar name={active.author} />
                <div className="min-w-0 flex-1">
                  <strong>{active.author}</strong>
                  <time>
                    {active.createdAt}
                    {active.editedAt ? " · Edited" : ""}
                  </time>
                </div>
                {menu(active)}
              </div>

              {editing?.kind === "issue" && editing.id === active.id ? (
                <InlineEditor
                  key={`issue-${active.id}`}
                  visible={visible}
                  label="Edit comment title"
                  text={active.title}
                  onCancel={() => setEditing(null)}
                  onSave={async (text, _attachments, expected) => {
                    if (await onUpdateIssues([active.id], { title: text }, { title: expected.text })) setEditing(null);
                  }}
                />
              ) : (
                <>
                  <p className="feedback-message">{renderRichTextWithMentions(active.title, mentionNames)}</p>
                  <ElementContextCard
                    ctx={getIssueElementContext(active)}
                    selectorFallback={active.elementSelector || active.clientDeviceInfo?.elementSelector}
                    onCopySelector={(sel) => void copySelectorText(sel)}
                    onCopyAiPrompt={() => void copyAiPrompt(active)}
                    onLocate={locate}
                  />
                  <ReactionChips
                    reactions={active.reactions}
                    reactionActors={active.reactionActors}
                    currentUserId={currentUserId}
                    currentUserName={currentUserName}
                    disabled={readOnly}
                    onToggleReaction={(emoji) => onToggleReaction?.(active.id, undefined, emoji)}
                  />
                </>
              )}

              {!readOnly ? (
                <div className="feedback-primary-actions">
                  <button
                    type="button"
                    className={cn("feedback-resolve-action", active.status === "done" && "is-done")}
                    onClick={() =>
                      onStatusChange(active.id, active.status === "done" ? "reopened" : "done")
                    }
                  >
                    {active.status === "done" ? <RotateCcw size={14} /> : <Check size={14} />}
                    {active.status === "done" ? "Reopen" : "Resolve"}
                  </button>
                  <button
                    type="button"
                    title="Copy structured prompt with element context for Cursor / Claude / AI Agent"
                    onClick={() => void copyAiPrompt(active)}
                  >
                    <Sparkles size={13} className="text-[#087BFF]" />
                    AI Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing({ kind: "issue", id: active.id })}
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="is-danger"
                    aria-label={`Delete feedback ${active.code}`}
                    title="Delete feedback · Can be undone"
                    onClick={() => onDeleteIssue?.(active.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ) : (
                <div className="feedback-primary-actions">
                  <button
                    type="button"
                    title="Copy structured prompt with element context for Cursor / Claude / AI Agent"
                    onClick={() => void copyAiPrompt(active)}
                  >
                    <Sparkles size={13} className="text-[#087BFF]" />
                    Copy AI Prompt
                  </button>
                </div>
              )}

              <div className="feedback-properties">
                <label>
                  Status
                  <select
                    aria-label="Feedback status"
                    disabled={readOnly}
                    value={active.status}
                    onChange={(event) => onStatusChange(active.id, event.target.value as IssueStatus)}
                  >
                    {Object.entries(ISSUE_STATUS_LABEL).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Priority
                  <select
                    aria-label="Feedback priority"
                    disabled={readOnly}
                    value={active.priority}
                    onChange={(event) =>
                      onUpdateIssues([active.id], { priority: event.target.value as Issue["priority"] })
                    }
                  >
                    <option value="low">Low</option>
                    <option value="medium">Normal</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>

              <div className="feedback-reply-count">
                <span>{active.comments.length} replies</span>
                <i />
              </div>
              {!active.comments.length && (
                <p className="feedback-no-replies">No replies yet. Be the first to leave a response below.</p>
              )}

              {active.comments.map((reply, replyIndex) => (
                <article className="feedback-reply" key={reply.id}>
                  <Avatar name={reply.author} />
                  <div className="feedback-reply-content">
                    <div className="feedback-byline">
                      <strong>{reply.author}</strong>
                      <time>
                        {reply.createdAt}
                        {reply.editedAt ? " · Edited" : ""}
                      </time>
                      {!readOnly && (userRole === "owner" || userRole === "admin" || reply.author === currentUserName) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            className="panel-icon-button reply-menu"
                            aria-label={`Options for reply ${replyIndex + 1}`}
                          >
                            <MoreHorizontal size={15} />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setEditing({ kind: "reply", id: reply.id })}>
                              <Pencil size={14} />
                              Edit reply
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-rose-600 focus:text-rose-700"
                              onSelect={() => onChangeReply(active.id, reply.id, null)}
                            >
                              <Trash2 size={14} />
                              Delete reply
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                    {editing?.kind === "reply" && editing.id === reply.id ? (
                      <InlineEditor
                        key={reply.id}
                        visible={visible}
                        label="Edit reply"
                        text={reply.body}
                        attachments={reply.attachments}
                        onCancel={() => setEditing(null)}
                        onSave={async (text, attachments, expected) => {
                          if (await onChangeReply(active.id, reply.id, { body: text, attachments }, { body: expected.text, attachments: expected.attachments })) setEditing(null);
                        }}
                      />
                    ) : (
                      <>
                        {reply.body && <p>{renderRichTextWithMentions(reply.body, mentionNames)}</p>}
                        {reply.attachments?.map((attachment) => (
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
                          reactions={reply.reactions}
                          reactionActors={reply.reactionActors}
                          currentUserId={currentUserId}
                          currentUserName={currentUserName}
                          disabled={readOnly}
                          onToggleReaction={(emoji) => onToggleReaction?.(active.id, reply.id, emoji)}
                        />
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {readOnly ? (
              <div className="feedback-readonly">Read-only milestone · Cannot edit historical versions</div>
            ) : (
              <form
                className={cn("feedback-composer relative", isDragOver && "feedback-composer-dragover")}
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
                  sendReply();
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
                        <Avatar name={person.name} />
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
                  ref={replyInput}
                  aria-label="Reply to thread"
                  placeholder="Write a reply… Type @ to mention (Ctrl+V to paste screenshot)"
                  rows={2}
                  maxLength={4000}
                  value={draft.text}
                  onPaste={handlePaste}
                  onChange={(event) => {
                    const nextVal = event.target.value;
                    const caret = event.target.selectionStart ?? nextVal.length;
                    updateDraft(active.id, (previous) => ({ ...previous, text: nextVal }));
                    const detected = detectActiveMention(nextVal, caret);
                    setActiveMention(detected);
                    setMentionIndex(0);
                  }}
                  onClick={(event) => {
                    const caret = event.currentTarget.selectionStart ?? draft.text.length;
                    setActiveMention(detectActiveMention(draft.text, caret));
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
                      sendReply();
                    }
                  }}
                />
                {uploading && (
                  <div className="feedback-upload-indicator">
                    <Loader2 size={13} className="animate-spin" />
                    <span>Uploading attachment...</span>
                  </div>
                )}
                {!!draft.attachments.length && (
                  <div className="feedback-attachments">
                    {draft.attachments.map((attachment) => (
                      <div key={attachment.id}>
                        <img src={attachment.url} alt={attachment.name} />
                        <button
                          type="button"
                          aria-label={`Remove image ${attachment.name}`}
                          onClick={() =>
                            updateDraft(active.id, (previous) => ({
                              ...previous,
                              attachments: previous.attachments.filter((image) => image.id !== attachment.id),
                            }))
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
                    ref={fileInput}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/svg+xml"
                    multiple
                    hidden
                    onChange={attachFiles}
                  />
                  <button
                    type="button"
                    className="composer-action"
                    disabled={uploading}
                    aria-label="Attach images"
                    onClick={() => fileInput.current?.click()}
                  >
                    <Paperclip size={15} />
                  </button>
                  <Popover
                    open={picker === "mention"}
                    onOpenChange={(open) => setPicker(open ? "mention" : null)}
                  >
                    <PopoverTrigger asChild>
                      <button type="button" className="composer-action" aria-label="Mention teammate">
                        <AtSign size={15} />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      side="top"
                      align="start"
                      className="w-52 p-1 max-h-56 overflow-y-auto"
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
                            <Avatar name={person.name} />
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
                      <button type="button" className="composer-action" aria-label="Insert emoji">
                        <Smile size={15} />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      side="top"
                      align="start"
                      className="flex p-1"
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
                    disabled={uploading || (!draft.text.trim() && !draft.attachments.length)}
                  >
                    <ArrowUp size={16} />
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
      {preview && visible && <AttachmentPreview attachment={preview} onClose={() => setPreview(null)} />}
    </section>
  );
});

export default FeedbackPanel;

function InlineEditor({
  text,
  attachments = EMPTY_ATTACHMENTS,
  label,
  visible,
  onSave,
  onCancel,
}: {
  text: string;
  attachments?: CommentAttachment[];
  label: string;
  visible: boolean;
  onSave: (text: string, attachments: CommentAttachment[], expected: Draft) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(text);
  const [images, setImages] = useState(attachments);
  const baseline = useRef({ text, attachments });
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.setSelectionRange(text.length, text.length);
  }, []);

  useEscapeDismiss(visible, onCancel, ESCAPE_PRIORITY.editor);

  return (
    <form
      className="feedback-inline-editor"
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving || (!value.trim() && !images.length)) return;
        setSaving(true);
        try { await onSave(value.trim(), images, baseline.current); }
        finally { setSaving(false); }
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
