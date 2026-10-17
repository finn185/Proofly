/* Dùng chung cho prototype Review Portal — data giả lập, chưa nối backend. */

export type AppMode = "browse" | "inspect" | "comment";

export type PanelTab = "tools" | "feedback" | "changes" | "versions" | "pages" | "activity";

export type ToolId = "select" | "markup" | "edit-text" | "style" | "measure";

export type MarkupToolId =
  | "pin"
  | "rectangle"
  | "circle"
  | "arrow"
  | "pen"
  | "highlight"
  | "text-note";

export type DemoRoute = "/" | "/products" | "/about" | `/products/${string}`;

export type ViewportPresetId = "desktop" | "tablet" | "mobile" | "custom";

export interface ViewportPreset {
  id: ViewportPresetId;
  label: string;
  width: number;
}

export const VIEWPORT_PRESETS: ViewportPreset[] = [
  { id: "desktop", label: "Desktop", width: 1440 },
  { id: "tablet", label: "Tablet", width: 820 },
  { id: "mobile", label: "Mobile", width: 390 },
];

export type VersionState = "draft" | "in-review" | "closed" | "archived";

export interface ReviewVersion {
  id: string;
  ordinal: number;
  title: string;
  notes: string;
  state: VersionState;
  createdBy: string;
  createdAt: string;
  isCurrent: boolean;
}

export type IssueStatus = "new" | "in-progress" | "in-review" | "done" | "reopened";

export interface Comment {
  id: string;
  author: string;
  authorRole: "owner" | "guest" | "approver";
  body: string;
  createdAt: string;
}

export interface Issue {
  id: string;
  code: string;
  title: string;
  pagePath: string;
  status: IssueStatus;
  priority: "low" | "medium" | "high";
  category: "text" | "style" | "layout" | "content";
  versionId: string;
  author: string;
  createdAt: string;
  comments: Comment[];
  anchorLabel?: string;
}

export interface ChangeDraft {
  id: string;
  title: string;
  kind: "text" | "style";
  status: "draft" | "submitted";
  versionId: string;
  pagePath: string;
  before: string;
  after: string;
  propertyName?: string;
  issueCode?: string;
}

export interface DemoPage {
  path: string;
  title: string;
  feedbackCount: number;
  lastChecked: string;
}

export type ActivityKind =
  | "issue-created"
  | "comment"
  | "status"
  | "proposal"
  | "version"
  | "approval";

export interface ActivityEvent {
  id: string;
  kind: ActivityKind;
  actor: string;
  summary: string;
  detail?: string;
  at: string;
}

export interface Participant {
  id: string;
  name: string;
  role: "owner" | "guest" | "approver";
  color: string;
  online: boolean;
}

export type ComparePairKind = "proposal" | "versions";

export interface CompareSelection {
  kind: ComparePairKind;
  left: string;
  right: string;
}

export const ISSUE_STATUS_LABEL: Record<IssueStatus, string> = {
  new: "Mới",
  "in-progress": "Đang xử lý",
  "in-review": "Chờ duyệt",
  done: "Hoàn thành",
  reopened: "Mở lại",
};

export const ISSUE_STATUS_STYLE: Record<IssueStatus, string> = {
  new: "bg-blue-50 text-blue-700 ring-blue-200",
  "in-progress": "bg-amber-50 text-amber-700 ring-amber-200",
  "in-review": "bg-violet-50 text-violet-700 ring-violet-200",
  done: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  reopened: "bg-rose-50 text-rose-700 ring-rose-200",
};
