import { Check, Copy, MoreHorizontal, Pencil, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import type { Issue } from "./types";

type Actions = {
  issue: Issue;
  onEdit: () => void;
  onResolve: () => void;
  onDelete: () => void;
  onCopyAiPrompt?: () => void;
  canEdit?: boolean;
  canResolve?: boolean;
  canDelete?: boolean;
};

export function IssueQuickActions({
  issue,
  onEdit,
  onResolve,
  onDelete,
  canEdit = true,
  canResolve = true,
  canDelete = true,
}: Actions) {
  return (
    <span className="issue-quick-actions" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
      {canEdit && (
        <button type="button" aria-label={`Edit feedback ${issue.code}`} title="Edit comment" onClick={onEdit}>
          <Pencil size={13} />
        </button>
      )}
      {canResolve && (
        <button
          type="button"
          aria-label={`${issue.status === "done" ? "Reopen" : "Resolve"} feedback ${issue.code}`}
          title={issue.status === "done" ? "Reopen feedback" : "Mark as resolved"}
          onClick={onResolve}
        >
          {issue.status === "done" ? <RotateCcw size={13} /> : <Check size={13} />}
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          className="is-danger"
          aria-label={`Delete feedback ${issue.code}`}
          title="Delete feedback (Del) · Can be undone"
          onClick={onDelete}
        >
          <Trash2 size={13} />
        </button>
      )}
    </span>
  );
}

export default function IssueActions({
  issue,
  onEdit,
  onResolve,
  onDelete,
  onCopy,
  onCopyAiPrompt,
  readOnly,
  canEdit = true,
  canResolve = true,
  canDelete = true,
}: Actions & { onCopy: () => void; readOnly: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="panel-icon-button feedback-row-actions"
        aria-label={`Options for feedback ${issue.code}`}
        onClick={(event) => event.stopPropagation()}
      >
        <MoreHorizontal size={17} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!readOnly && canEdit && (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil size={14} />
            Edit feedback
          </DropdownMenuItem>
        )}
        {!readOnly && canResolve && (
          <DropdownMenuItem onSelect={onResolve}>
            {issue.status === "done" ? <RotateCcw size={14} /> : <Check size={14} />}
            {issue.status === "done" ? "Reopen feedback" : "Mark as resolved"}
          </DropdownMenuItem>
        )}
        {onCopyAiPrompt && (
          <DropdownMenuItem onSelect={onCopyAiPrompt} className="text-[#0055F4] font-medium">
            <Sparkles size={14} />
            Copy AI Prompt
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={onCopy}>
          <Copy size={14} />
          Copy content
        </DropdownMenuItem>
        {!readOnly && canDelete && (
          <DropdownMenuItem
            className="text-rose-600 focus:text-rose-700 focus:bg-rose-50"
            onSelect={onDelete}
          >
            <Trash2 size={14} />
            Delete feedback
            <span className="menu-shortcut">Del</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
