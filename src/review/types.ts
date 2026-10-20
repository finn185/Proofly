/* Common types for Proofly Review Portal */

export type AppMode = "browse" | "inspect";

export type PanelTab = "feedback" | "changes" | "versions" | "pages" | "activity";

export type ToolId = "select" | "select-element" | "comment" | "markup" | "edit-text";

export interface ElementContext {
  /** Primary CSS selector to locate the element */
  selector: string;
  /** Fallback ancestor selector (e.g. menu trigger or parent container) when target is inside a dynamic/closed dropdown */
  containerSelector?: string;
  /** HTML tag name in lowercase, e.g. 'a', 'button', 'img', 'h2' */
  tagName: string;
  /** Human-readable label for the element, e.g. 'Link "Gift cards"' or 'Button "Add to cart"' */
  label: string;
  /** Visible text content inside the element (trimmed, up to 300 chars) */
  text?: string;
  /** DOM hierarchy breadcrumb with meaningful names, e.g. 'header > nav > "Accessories" > a ("Gift cards")' */
  breadcrumb: string;
  /** Sanitized outerHTML snippet (up to 400 chars) for AI coding agent context */
  htmlSnippet?: string;
  /** Key HTML attributes */
  attributes?: {
    id?: string;
    className?: string;
    href?: string;
    src?: string;
    alt?: string;
    role?: string;
    ariaLabel?: string;
    dataTestId?: string;
  };
  /** Key computed styles at capture time */
  computedStyles?: {
    fontSize?: string;
    fontWeight?: string;
    color?: string;
    backgroundColor?: string;
    padding?: string;
    borderRadius?: string;
    dimensions?: string;
  };
  /** Whether the element was inside a dynamic/floating overlay, dropdown, menu, dialog, or popover */
  isDynamic?: boolean;
  /** Label of the dynamic parent trigger/container if applicable (e.g., 'Accessories') */
  dynamicParentLabel?: string;
}

export type MarkupToolId =
  | "arrow"
  | "rectangle"
  | "circle"
  | "pen"
  | "highlight";

export const MARKUP_COLORS = [
  { id: "brand-blue", value: "#087BFF", label: "Proofly Blue" },
  { id: "purple", value: "#8b5cf6", label: "Purple" },
  { id: "pink", value: "#ec4899", label: "Pink" },
  { id: "red", value: "#ef4444", label: "Red" },
  { id: "orange", value: "#f97316", label: "Orange" },
  { id: "yellow", value: "#eab308", label: "Yellow" },
  { id: "green", value: "#10b981", label: "Green" },
  { id: "dark", value: "#18181b", label: "Dark" },
] as const;

export type MarkupColor = (typeof MARKUP_COLORS)[number]["value"];

export type Annotation = { documentHeight?: number; id: string; scope: string; kind: MarkupToolId; x: number; y: number; w: number; h: number; points: { x: number; y: number }[]; note: string; color?: string; reverseX?: boolean; reverseY?: boolean };

export interface TextEdit {
  id: string;
  project_id: string;
  version_key: string;
  page_path: string;
  selector: string;
  before_text: string;
  after_text: string;
}
export interface TextEditDraft { selector: string; before: string; after: string; editId?: string }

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
  revision: number;
  baselineStatus: "PENDING" | "CAPTURING" | "READY" | "FAILED";
  baselineError?: string;
  baselineDigest?: string;
  capturedAt?: string;
  websiteUrl: string;
  pageScope: string[];
  connectionChanged: boolean;
  approval?: { status: string; required: number; approved: number };
  requiredIssueIds?: string[];
  observation?: { status: "MATCH" | "DRIFT" | "UNKNOWN"; checked_at: string };
}

export type IssueStatus = "new" | "in-progress" | "in-review" | "done" | "reopened";

export interface CommentAttachment {
  id: string;
  name: string;
  url: string;
  size?: number;
  mimeType?: string;
  createdAt?: string;
}

export type UserRole = "owner" | "admin" | "reviewer" | "client" | "approver" | "guest";

export interface Comment {
  editedAt?: string;
  attachments?: CommentAttachment[];
  id: string;
  author: string;
  authorRole: UserRole;
  body: string;
  createdAt: string;
  reactions?: Record<string, string[]>;
  reactionActors?: Record<string, Record<string, string>>;
}

export interface IssueArea {
  points?: { x: number; y: number }[];
  color?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind?: MarkupToolId;
}

export interface Issue {
  sourceIssueId?: string;
  projectId?: string;
  editedAt?: string;
  anchor?: { x: number; y: number; viewportWidth: number; documentHeight?: number };
  area?: IssueArea;
  createdAtTimestamp: number;
  id: string;
  code: string;
  title: string;
  description?: string;
  elementSelector?: string;
  elementContext?: ElementContext;
  clientDeviceInfo?: { browser?: string; os?: string; viewport?: string; elementSelector?: string; elementContext?: ElementContext; reactions?: Record<string, string[]>; reactionActors?: Record<string, Record<string, string>> };
  assignee?: { id: string; name: string; avatarColor?: string };
  tags?: string[];
  devNotes?: string;
  pagePath: string;
  status: IssueStatus;
  priority: "low" | "medium" | "high";
  category: "text" | "style" | "layout" | "content";
  type?: "Incident" | "Problem" | "Question" | "Bug";
  subStatus?: string;
  versionId: string;
  author: string;
  createdAt: string;
  comments: Comment[];
  anchorLabel?: string;
  reactions?: Record<string, string[]>;
  reactionActors?: Record<string, Record<string, string>>;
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
  role: UserRole;
  color: string;
  online: boolean;
  avatar?: string;
  email?: string;
  isCurrentUser?: boolean;
  isGuest?: boolean;
}

export type ComparePairKind = "proposal" | "versions";

export interface CompareSelection {
  kind: ComparePairKind;
  left: string;
  right: string;
}

export const ISSUE_STATUS_LABEL: Record<IssueStatus, string> = {
  new: "New",
  "in-progress": "In Progress",
  "in-review": "In Review",
  done: "Resolved",
  reopened: "Reopened",
};

export const ISSUE_STATUS_STYLE: Record<IssueStatus, string> = {
  new: "bg-blue-50 text-blue-700 ring-blue-200",
  "in-progress": "bg-amber-50 text-amber-700 ring-amber-200",
  "in-review": "bg-violet-50 text-violet-700 ring-violet-200",
  done: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  reopened: "bg-rose-50 text-rose-700 ring-rose-200",
};
