import { Check, Copy, MoreHorizontal, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import type { Issue } from "./types";

type Actions = { issue: Issue; onEdit: () => void; onResolve: () => void; onDelete: () => void };

export function IssueQuickActions({ issue, onEdit, onResolve, onDelete }: Actions) {
  return <span className="issue-quick-actions" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
    <button type="button" aria-label={`Chỉnh sửa góp ý ${issue.code}`} title="Chỉnh sửa nội dung" onClick={onEdit}><Pencil size={13} /></button>
    <button type="button" aria-label={`${issue.status === "done" ? "Mở lại" : "Hoàn thành"} góp ý ${issue.code}`} title={issue.status === "done" ? "Mở lại góp ý" : "Đánh dấu hoàn thành"} onClick={onResolve}>{issue.status === "done" ? <RotateCcw size={13} /> : <Check size={13} />}</button>
    <button type="button" className="is-danger" aria-label={`Xóa góp ý ${issue.code}`} title="Xóa góp ý (Delete) · Có thể hoàn tác" onClick={onDelete}><Trash2 size={13} /></button>
  </span>;
}

export default function IssueActions({ issue, onEdit, onResolve, onDelete, onCopy, readOnly }: Actions & { onCopy: () => void; readOnly: boolean }) {
  return <DropdownMenu><DropdownMenuTrigger className="panel-icon-button feedback-row-actions" aria-label={`Tùy chọn góp ý ${issue.code}`} onClick={(event) => event.stopPropagation()}><MoreHorizontal size={17} /></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {!readOnly && <><DropdownMenuItem onSelect={onEdit}><Pencil size={14} />Chỉnh sửa góp ý</DropdownMenuItem><DropdownMenuItem onSelect={onResolve}>{issue.status === "done" ? <RotateCcw size={14} /> : <Check size={14} />}{issue.status === "done" ? "Mở lại góp ý" : "Đánh dấu hoàn thành"}</DropdownMenuItem></>}
      <DropdownMenuItem onSelect={onCopy}><Copy size={14} />Sao chép nội dung</DropdownMenuItem>
      {!readOnly && <DropdownMenuItem className="text-rose-600 focus:text-rose-700 focus:bg-rose-50" onSelect={onDelete}><Trash2 size={14} />Xóa góp ý<span className="menu-shortcut">Del</span></DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
